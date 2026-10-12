# -*- coding: utf-8 -*-
"""跨平台性能探针：单核 / 多核 / 磁盘顺序写，三项计时。

用法:
    python bench.py <磁盘测试文件路径> [多核进程数]
多核进程数缺省取 min(os.cpu_count(), 8)。测试文件跑完即删。
"""
import os
import sys
import time

LOOP_N = 10_000_000


def worker(_):
    s = 0
    for i in range(LOOP_N):
        s += i * i
    return s


def bench_single():
    t = time.perf_counter()
    worker(0)
    return time.perf_counter() - t


def bench_multi(n):
    from multiprocessing import Pool
    t = time.perf_counter()
    with Pool(n) as p:
        p.map(worker, range(n))
    return time.perf_counter() - t


def bench_disk(path):
    buf = os.urandom(1024 * 1024)
    t = time.perf_counter()
    with open(path, 'wb') as f:
        for _ in range(512):
            f.write(buf)
        f.flush()
        os.fsync(f.fileno())
    dt = time.perf_counter() - t
    os.remove(path)
    return dt, 512 / dt


if __name__ == '__main__':
    disk_path = sys.argv[1] if len(sys.argv) > 1 else 'bench.tmp'
    procs = int(sys.argv[2]) if len(sys.argv) > 2 else min(os.cpu_count() or 1, 8)
    import platform
    print('python', platform.python_version(), '|', platform.platform())
    s_dt = bench_single()
    print(f'single-core loop({LOOP_N:,}): {s_dt:.2f}s')
    m_dt = bench_multi(procs)
    print(f'multi-core x{procs}: {m_dt:.2f}s')
    d_dt, speed = bench_disk(disk_path)
    print(f'disk seq write 512MB + fsync: {d_dt:.2f}s ({speed:.0f} MB/s)')
