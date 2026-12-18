# Model weights licenses

All trained models used by PocketEcho are for noncommercial research and teaching only. They are research software, not a medical device, have not been cleared by any regulator, and must not be used for diagnosis or treatment decisions.

## SimpsonEF LV models

The SimpsonEF networks (`frametracer.pt`, `beatfinder.pt`, `beattracer.pt`, `conformal.json`) and their ONNX exports are released by their authors under the **Creative Commons Attribution-NonCommercial 4.0 International** license (CC BY-NC 4.0), for research and noncommercial use only. They were trained on the EchoNet-Dynamic dataset (Stanford University), and their use is also subject to the EchoNet-Dynamic Research Use Agreement. Obtain the dataset and accept its terms from the provider before training or redistributing models.

Source: <https://github.com/gowthamaanp/simpsonef>. License: <https://creativecommons.org/licenses/by-nc/4.0/>.

## PocketEcho atrial models v1 and v2

The atrial checkpoints published in this repository's `atria-v1` and `atria-v2` releases, and their ONNX exports, are released under CC BY-NC 4.0. They were trained on CardiacUDC as described in `models/README.md`. Copyright 2026 Kurt Hu.

## PLAX EF model

The PLAX video model by Zhiyuan Gao, Dominic Yurk and Yaser S. Abu-Mostafa is released by its authors under CC BY-NC 4.0. Its EF labels were derived from MIMIC-IV-ECHO. Source: <https://huggingface.co/Jeff4899/202509_PLAX_EF>.

## EchoNet-RV segmentation model

The optional RV files are converted from the EchoNet-RV v1 checkpoint by Tokodi et al. and remain under the GNU General Public License v3, as distributed upstream. See `LICENSE-RV.md` and <https://github.com/echonet/RV>.
