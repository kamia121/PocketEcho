"""Fit a small per-frame CNN. Select by validation loss, never by test performance."""
import copy
import sys
from pathlib import Path

import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

from prepare import NAMES


def dataset(root, split):
    with np.load(root / (split + '.npz')) as data:
        return torch.from_numpy(data['x']), torch.from_numpy(data['y'])


def classifier():
    layers = []
    channels = 1
    for width in (16, 24, 40, 64):
        for stride in (2, 1):
            layers.extend([nn.Conv2d(channels, width, 3, stride, 1, bias=False),
                           nn.BatchNorm2d(width), nn.ReLU()])
            channels = width
    return nn.Sequential(*layers, nn.AvgPool2d(2), nn.Flatten(), nn.Dropout(.25),
                         nn.Linear(64 * 2 * 2, len(NAMES)))


def augment(x):
    n = len(x)
    transform = torch.eye(2, 3).repeat(n, 1, 1)
    transform[:, :, :2] *= torch.empty(n, 1, 1).uniform_(.88, 1.12)
    transform[:, :, 2].uniform_(-.10, .10)
    x = F.grid_sample(x, F.affine_grid(transform, x.shape, align_corners=False),
                      align_corners=False)
    gain = torch.empty(n, 1, 1, 1).uniform_(.7, 1.3)
    offset = torch.empty(n, 1, 1, 1).uniform_(-.05, .08)
    return (gain * x + offset + .02 * torch.randn_like(x)).clamp(0, 1)


@torch.no_grad()
def scores(model, x):
    model.eval()
    inputs = x.reshape(-1, 1, 64, 64)
    return torch.cat([model(batch.float() / 255).softmax(1)
                      for batch in inputs.split(128)]).view(len(x), -1, len(NAMES))


def train(root, out):
    torch.manual_seed(18)
    torch.set_num_threads(4)
    x, y = dataset(root, 'train')
    cx, cy = dataset(root, 'camus-train')
    # Draw two frames per CAMUS loop independently each epoch, one per EV9V loop.
    x, y = torch.cat([x, cx, cx]), torch.cat([y, cy, cy])
    validation = [dataset(root, name) for name in ('validation', 'camus-validation')]
    model = classifier().to(memory_format=torch.channels_last)
    optimizer = torch.optim.AdamW(model.parameters(), lr=.003)
    epochs = 40
    schedule = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, epochs)
    best_loss = float('inf')
    for epoch in range(epochs):
        model.train()
        for ids in torch.randperm(len(x)).split(96):
            frames = x[ids, torch.randint(x.shape[1], (len(ids),))].float()[:, None] / 255
            loss = F.cross_entropy(model(augment(frames)), y[ids])
            optimizer.zero_grad()
            loss.backward()
            optimizer.step()
        schedule.step()
        losses, report = [], []
        for vx, vy in validation:
            probs = scores(model, vx).mean(1)
            losses.append(F.nll_loss(probs.clamp_min(1e-9).log(), vy).item())
            report.append(round((probs.argmax(1) == vy).float().mean().item(), 3))
        # Equal weight per source. Held-out test clips never enter model selection.
        val_loss = sum(losses) / len(losses)
        print(f'{epoch+1} loss {val_loss:.4f} EV9V/CAMUS validation accuracy {report}', flush=True)
        if val_loss < best_loss:
            best_loss = val_loss
            best = copy.deepcopy(model)
            best_epoch = epoch + 1

    print("Selected epoch", best_epoch)
    torch.onnx.export(best, torch.zeros(6, 1, 64, 64), out, opset_version=17,
                      input_names=['frames'], output_names=['logits'], dynamo=False)


if __name__ == '__main__':
    train(Path(sys.argv[1]), Path(sys.argv[2]))
