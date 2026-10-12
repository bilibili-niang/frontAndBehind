# perf-probe 性能探针

## 用途

对比本机（Windows VM）与生产服务器（122.51.117.18）硬件性能时使用的跨平台基准脚本：单核循环、多核循环（multiprocessing）、磁盘顺序写 512MB + fsync 三项计时。

## 用法

```bash
# 本机
python bench.py C:/Users/andes/AppData/Local/Temp/bench.tmp

# 服务器（paramiko SFTP 上传后）
python3 bench.py /tmp/bench.tmp
```

多核进程数缺省 `min(os.cpu_count(), 8)`，可由第二个参数覆盖。测试文件跑完自动删除。

## 2026-10-12 实测结论

- 本机：Xeon Skylake 4C8T @2.39GHz / 8GB / VirtIO 盘（OpenStack Nova 虚机，Win10）。单核 loop 2.97~5.15s 波动大；进程 CPU 时间≈挂钟时间（虚机内不被抢，慢在虚拟化层限流/宿主超售）；8 核并行 4.49s；顺序写 C/P/D 盘均 75~89 MB/s
- 服务器：AMD EPYC 7K83 1C2T（腾讯云 CVM/KVM，Ubuntu 24.04）/ 2GB + 1.9G swap（1.4G 已换页）/ 50G 云盘。单核空闲时 0.57s、常态 1.03~1.06s（3 次稳定，无 steal）；2 核并行 1.10s；顺序写 342 MB/s；观测期间 vmstat wa≈47%（恰有 IO 任务在跑）
- 结论：总吞吐打平（本机 8 任务/4.49s≈1.78/s，服务器 2 任务/1.10s≈1.82/s）；单核与磁盘服务器反超（单核 2~5 倍、磁盘 4 倍）；内存本机碾压（服务器已重度 swap）
- 复测入口：`python bench.py <tmp路径>`；timing3.py 为单核 3 连测（SFTP 上传服务器跑）
