"""Noncommercial PLAX research export from Gao et al. See models/README.md."""
import hashlib, sys, io
from pathlib import Path
import numpy as np
import torch, torchvision, onnx
from onnx import helper, numpy_helper, TensorProto

torch.set_num_threads(3)
path = Path(sys.argv[1])
if hashlib.sha256(path.read_bytes()).hexdigest() != '94b67d499e6bdfeb941a4e65a944131acf89ae87a7b484a7adebbbca8aba2e18':
    raise ValueError('Incorrect PLAX checkpoint')
net = torchvision.models.video.r2plus1d_18(weights=None)
net.fc = torch.nn.Linear(net.fc.in_features, 1)
net.load_state_dict(torch.load(path, map_location='cpu', weights_only=True), strict=True)


class Video(torch.nn.Module):
    def __init__(self):
        super().__init__()
        self.net = net
        for key, data in [('mean',[.43216,.394666,.37645]), ('std',[.22803,.22145,.216989])]:
            self.register_buffer(key, torch.tensor(data).reshape(1,3,1,1,1))

    def forward(self, rgb):
        x = rgb.permute(0,4,1,2,3).float()/255
        return self.net((x-self.mean)/self.std)


model = Video().eval()
buf = io.BytesIO()
with torch.no_grad():
    torch.onnx.export(model, torch.zeros(1,64,112,112,3,dtype=torch.uint8), buf,
                      opset_version=17,input_names=['rgb'],output_names=['ef'],dynamo=False)
m=onnx.load_from_string(buf.getvalue())
casts=[]
for w in m.graph.initializer:
    if w.data_type!=TensorProto.FLOAT or np.prod(w.dims)<128: continue
    name=w.name
    arr=numpy_helper.to_array(w).astype(np.float16)
    assert np.isfinite(arr).all()
    w.CopyFrom(numpy_helper.from_array(arr,name+'_half'))
    casts.append(helper.make_node('Cast',[w.name],[name],to=TensorProto.FLOAT))
for node in reversed(casts):m.graph.node.insert(0,node)
onnx.checker.check_model(m)
data=m.SerializeToString()
print(len(data),hashlib.sha256(data).hexdigest())
out=Path(sys.argv[2])
out.mkdir(parents=True,exist_ok=True)
for i in range(0,len(data),10_000_000):
    (out/f'plax-{i//10_000_000}.bin').write_bytes(data[i:i+10_000_000])
