import time
for i in range(3):
    t0 = time.perf_counter()
    c0 = time.process_time()
    s = 0
    for k in range(10_000_000):
        s += k * k
    wall = time.perf_counter() - t0
    cpu = time.process_time() - c0
    print(f'run{i+1}: wall {wall:.2f}s | cpu {cpu:.2f}s | preempt {max(0, (1-cpu/wall))*100:.0f}%')
