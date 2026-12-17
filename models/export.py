"""Build an optional browser model from the official EchoNet-RV v1 checkpoint.
Modified for single-frame grayscale input, channel 0 logits and FP16 storage.
"""
import hashlib, sys, io
from pathlib import Path
import numpy as np
import torch, torchvision, onnx
from onnx import helper, numpy_helper, TensorProto
path=Path(sys.argv[1])
if hashlib.sha256(path.read_bytes()).hexdigest()!='eca122d97ca03312aa701de401484c5e37e86693aadb76da64ffac4610e81eb5':
    raise ValueError('Incorrect EchoNet-RV checkpoint')
with torch.serialization.safe_globals([np.core.multiarray._reconstruct,np.dtype,np.ndarray,type(np.dtype('float32')),type(np.dtype('float64'))]):
    ck=torch.load(path,map_location='cpu',weights_only=True)
print(ck['mean'],ck['std'])
net=torchvision.models.segmentation.deeplabv3_resnet50(weights=None,weights_backbone=None,num_classes=3)
net.load_state_dict({k.removeprefix('module.'):v for k,v in ck['state_dict'].items() if 'aux_classifier' not in k})
class Segment(torch.nn.Module):
    def __init__(self):
        super().__init__()
        self.net=net
        for key in ('mean','std'):
            self.register_buffer(key,torch.as_tensor(ck[key],dtype=torch.float32).reshape(1,3,1,1))
    def forward(self,x):
        return self.net((x-self.mean)/self.std)['out'][:,0]
model=Segment().eval()
buf=io.BytesIO()
with torch.no_grad():
    torch.onnx.export(model,torch.zeros(1,1,112,112),buf,opset_version=17,input_names=['gray'],output_names=['mask'],dynamo=False)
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
    (out/f'rv-{i//10_000_000}.bin').write_bytes(data[i:i+10_000_000])
