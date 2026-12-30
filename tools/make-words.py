"""Makes one Sounds clip with Piper: python make-words.py voice.onnx "word" out.wav
Listen before you ship it: very short words sometimes come out wrong, so try a few values of length and noise."""
import sys
from piper_tts import PiperVoice, SynthesisConfig
import numpy as np, soundfile as sf
v = PiperVoice.load(sys.argv[1])
a = np.concatenate([c.audio_float_array for c in v.synthesize(sys.argv[2], SynthesisConfig(length_scale=1.2, noise_scale=.4, noise_w_scale=.5))])
sf.write(sys.argv[3], a, v.config.sample_rate)
