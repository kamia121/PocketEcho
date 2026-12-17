"""Train PocketEcho's research A4C segmenter. See models/README.md for provenance."""
import hashlib
import sys
from pathlib import Path

import cv2
import numpy as np
import pyarrow.parquet as pq
import torch
from torch import nn
from torch.nn import functional as F

torch.manual_seed(711)
torch.set_num_threads(6)
cv2.setNumThreads(1)
side = 112


def load(path):
    assert hashlib.sha256(path.read_bytes()).hexdigest() == 'c286113c007fe869d15033255d86d0d38c61b4825ec8f463237eb5169f5499d7'
    groups = [set(), set()]
    rows = [[], []]
    for batch in pq.ParquetFile(path).iter_batches(batch_size=64):
        for row in batch.to_pylist():
            # Only sparse annotations with all four chambers. Exclude all dense twins.
            if row['gt_dense']:
                continue
            image, mask = [cv2.imdecode(np.frombuffer(row[k]['bytes'], np.uint8), 0)
                           for k in ('image', 'mask')]
            if not np.array_equal(np.unique(mask), np.arange(5)):
                continue
            h, w = mask.shape
            left = (w - h) // 2
            pair = [cv2.resize(a[:, left:left+h], (side, side), interpolation=method)
                    for a, method in [(image, cv2.INTER_AREA), (mask, cv2.INTER_NEAREST)]]
            key = row['group_id']
            test = int(hashlib.sha256(key.encode()).hexdigest(), 16) % 5 == 0
            groups[test].add(key)
            rows[test].append(np.stack(pair))
    assert groups[0].isdisjoint(groups[1])
    print('train/test groups', *map(len, groups), 'frames', *map(len, rows))
    return [torch.from_numpy(np.stack(r)).float() for r in rows]


def block(i, o, stride=1):
    return nn.Sequential(nn.Conv2d(i, o, 3, stride, 1, bias=False), nn.BatchNorm2d(o), nn.ReLU(),
                         nn.Conv2d(o, o, 3, padding=1, bias=False), nn.BatchNorm2d(o), nn.ReLU())


class Chambers(nn.Module):
    def __init__(self):
        super().__init__()
        self.a = block(3, 12, 2)
        self.b = block(12, 24, 2)
        self.c = block(24, 48, 2)
        self.d = block(48, 72, 2)
        self.e = block(72+48, 48)
        self.f = block(48+24, 24)
        self.g = block(24+12, 12)
        self.out = nn.Conv2d(12, 5, 1)
        grid = torch.linspace(-1, 1, side)
        self.register_buffer('xy', torch.stack(torch.meshgrid(grid, grid, indexing='ij'))[None])

    def forward(self, x):
        x = (x-x.mean((2, 3), keepdim=True)) / (x.var((2, 3), keepdim=True, unbiased=False)+64).sqrt()
        a = self.a(torch.cat([x, self.xy.expand(x.shape[0], -1, -1, -1)], 1))
        b = self.b(a)
        c = self.c(b)
        y = self.d(c)
        for layer, skip in [(self.e,c), (self.f,b), (self.g,a)]:
            y = layer(torch.cat([F.interpolate(y, scale_factor=2), skip], 1))
        return F.interpolate(self.out(y), scale_factor=2, mode='bilinear', align_corners=False)


def augment(batch):
    n = len(batch)
    angle = torch.rand(n)*.32-.16
    z = torch.rand(n)*.36+.79
    u, v = angle.cos()*z, angle.sin()*z
    x, y = torch.rand(2, n)*.18-.09
    grid = F.affine_grid(torch.stack([u,-v,x,v,u,y], 1).view(n,2,3), batch.shape, align_corners=False)
    a = F.grid_sample(batch[:, :1], grid, align_corners=False)
    b = F.grid_sample(batch[:, 1:], grid, mode='nearest', align_corners=False)
    a = 255*(a/255).pow(torch.rand(n,1,1,1)*.65+.7)
    if len(sys.argv)>3:
        # Synthetic exposure, veiling glare, and resolution variation.
        def rand():
            return torch.rand(n,1,1,1)
        blurred = F.avg_pool2d(a,3,1,1)
        a = a + rand()*.72*(blurred-a)
        a = a*(.72+rand()*.9)
        gx,gy = torch.linspace(-1,1,side).view(1,1,1,-1),torch.linspace(-1,1,side).view(1,1,-1,1)
        shadow = 1+(rand()-.5)*gx*.55+(rand()-.5)*gy*.55
        light = torch.exp(-((gx-2*rand()+1)**2/(.01+rand()*.1)+(gy+1-rand()*.7)**2/.24))
        a = (a*shadow+(rand()*62)*shadow+light*rand()*190).clamp(0,255)
    return a+torch.randn_like(a)*torch.rand(n,1,1,1)*6, b[:,0].long()


def dice(pred, label):
    truth = torch.stack([label == k for k in range(1,5)], 1)
    return (2*(pred*truth).sum((2,3)) + 1) / (pred.sum((2,3))+truth.sum((2,3))+1)


if __name__ == '__main__':
    train, test = load(Path(sys.argv[1]))
    net = Chambers().to(memory_format=torch.channels_last)
    tune = len(sys.argv)>3
    if tune:
        net.load_state_dict(torch.load(sys.argv[3], map_location='cpu', weights_only=True))
    epochs = 20 if tune else 32
    opt = torch.optim.AdamW(net.parameters(), lr=.0007 if tune else .003)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(opt, epochs, eta_min=.00015)
    for epoch in range(epochs):
        net.train()
        scores = []
        for i in torch.randperm(len(train)).split(24):
            x, y = augment(train[i])
            logits = net(x.contiguous(memory_format=torch.channels_last))
            score = dice(logits.softmax(1)[:,1:], y).mean()
            loss = 1-score+F.cross_entropy(logits,y,weight=torch.tensor([.18,1,1,1,1]))
            if tune:
                target = torch.stack([(y==k).sum((1,2)) for k in (2,3)],1)
                predicted = logits.softmax(1)[:,2:4].sum((2,3))
                loss = loss + .13*((predicted-target).abs()/(target+40)).mean()
            opt.zero_grad()
            loss.backward()
            opt.step()
            scores.append(float(score.detach()))
        scheduler.step()
        print(epoch+1, np.mean(scores))
        if (epoch+1)%4 == 0:
            torch.save(net.state_dict(),sys.argv[2]+'.pt')
    net.eval()
    with torch.no_grad():
        pred = torch.cat([net(b[:,:1]).argmax(1) for b in test.split(16)])
        masks = torch.stack([pred==k for k in range(1,5)],1)
        scores = dice(masks, test[:,1])
        print('held out frame Dice LV LA RA RV',scores.mean(0), '10th percentile',scores.quantile(.1,dim=0))
        torch.onnx.export(net, torch.zeros(1,1,112,112), sys.argv[2], opset_version=17,
                          input_names=['gray'], output_names=['logits'], dynamo=False)
