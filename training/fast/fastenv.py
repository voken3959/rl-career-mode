"""ctypes wrapper around the Rust air-dribble environment (libairfast / airfast.dll)."""
import ctypes
import os
import sys

import numpy as np

OBS = 34
INFO = 8
HEADS = [3, 3, 3, 3, 2, 2]
KINDS = ["fly", "loft", "bounce", "roll", "wall"]
DEFAULT_MIX = [0.15, 0.30, 0.15, 0.25, 0.15]


def find_library():
    here = os.path.dirname(os.path.abspath(__file__))
    names = {"win32": "airfast.dll", "darwin": "libairfast.dylib"}.get(sys.platform, "libairfast.so")
    for d in (here, os.path.join(here, "target", "release")):
        p = os.path.join(d, names)
        if os.path.exists(p):
            return p
    raise FileNotFoundError(f"{names} not found next to fastenv.py or in target/release. Build it with: cargo build --release (in training/fast)")


class FastEnv:
    def __init__(self, n, seed=1, mix=DEFAULT_MIX, threads=None):
        self.lib = ctypes.CDLL(find_library())
        self.lib.airfast_new.restype = ctypes.c_void_p
        self.lib.airfast_new.argtypes = [ctypes.c_int, ctypes.c_uint64, ctypes.c_void_p]
        P = ctypes.c_void_p
        sig = {
            "airfast_free": [P],
            "airfast_reset": [P, P],
            "airfast_set_mix": [P, P],
            "airfast_step": [P, ctypes.c_int, P, P, P, P, P],
        }
        for name, args in sig.items():
            fn = getattr(self.lib, name)
            fn.restype = None
            fn.argtypes = args
        self.n = n
        self.threads = threads or os.cpu_count() or 1
        m = np.ascontiguousarray(mix, dtype=np.float64)
        self.h = ctypes.c_void_p(self.lib.airfast_new(n, seed, m.ctypes.data))
        self.obs = np.zeros((n, OBS), dtype=np.float32)
        self.rew = np.zeros(n, dtype=np.float32)
        self.done = np.zeros(n, dtype=np.uint8)
        self.info = np.zeros((n, INFO), dtype=np.float32)
        self.lib.airfast_reset(self.h, self.obs.ctypes.data)

    def set_mix(self, mix):
        m = np.ascontiguousarray(mix, dtype=np.float64)
        self.lib.airfast_set_mix(self.h, m.ctypes.data)

    def step(self, actions):
        a = np.ascontiguousarray(actions, dtype=np.int32)
        self.lib.airfast_step(self.h, self.threads, a.ctypes.data, self.obs.ctypes.data, self.rew.ctypes.data, self.done.ctypes.data, self.info.ctypes.data)
        return self.obs, self.rew, self.done, self.info

    def close(self):
        if self.h:
            self.lib.airfast_free(self.h)
            self.h = None

    def __del__(self):
        try:
            self.close()
        except Exception:
            pass


MOBS = 95
MACT = 7
MINFO = 12
MATCH_HEADS = [3, 3, 3, 3, 2, 2, 2]


class FastMatch:
    """Batch of 1v1 self-play matches. Observations/rewards are per agent: row 2*i is match i's blue car, row 2*i+1 its orange car."""

    def __init__(self, n, seed=1, p_kickoff=0.35, threads=None):
        self.lib = ctypes.CDLL(find_library())
        P = ctypes.c_void_p
        self.lib.matchfast_new.restype = P
        self.lib.matchfast_new.argtypes = [ctypes.c_int, ctypes.c_uint64, ctypes.c_double]
        for name, args in {
            "matchfast_free": [P],
            "matchfast_set_kickoff": [P, ctypes.c_double],
            "matchfast_reset": [P, P],
            "matchfast_step": [P, ctypes.c_int, P, P, P, P, P],
        }.items():
            fn = getattr(self.lib, name)
            fn.restype = None
            fn.argtypes = args
        self.n = n
        self.threads = threads or os.cpu_count() or 1
        self.h = ctypes.c_void_p(self.lib.matchfast_new(n, seed, p_kickoff))
        self.obs = np.zeros((2 * n, MOBS), dtype=np.float32)
        self.rew = np.zeros(2 * n, dtype=np.float32)
        self.done = np.zeros(n, dtype=np.uint8)
        self.info = np.zeros((n, MINFO), dtype=np.float32)
        self.lib.matchfast_reset(self.h, self.obs.ctypes.data)

    def set_kickoff(self, p):
        self.lib.matchfast_set_kickoff(self.h, p)

    def step(self, actions):
        a = np.ascontiguousarray(actions, dtype=np.int32)
        self.lib.matchfast_step(self.h, self.threads, a.ctypes.data, self.obs.ctypes.data, self.rew.ctypes.data, self.done.ctypes.data, self.info.ctypes.data)
        return self.obs, self.rew, self.done, self.info

    def close(self):
        if self.h:
            self.lib.matchfast_free(self.h)
            self.h = None

    def __del__(self):
        try:
            self.close()
        except Exception:
            pass
