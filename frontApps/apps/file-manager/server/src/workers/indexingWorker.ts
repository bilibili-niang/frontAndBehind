import { FileIndexer } from '../services/fileIndexer';

type WorkerCommand =
  | { type: 'start'; paths: string[] }
  | { type: 'stop' };

const indexer = new FileIndexer();

function send(payload: any) {
  if (typeof process.send === 'function') {
    process.send(payload);
  }
}

process.on('message', async (msg: WorkerCommand) => {
  if (!msg || typeof msg !== 'object') return;

  if (msg.type === 'stop') {
    indexer.stopIndexing();
    return;
  }

  if (msg.type === 'start') {
    const paths = Array.isArray(msg.paths) ? msg.paths : [];
    try {
      await indexer.startIndexing(paths, {
        excludeNodeModules: true,
        onProgress: (progress) => {
          send({ type: 'progress', ...progress, isIndexing: true });
        }
      });

      const finalProgress = indexer.getProgress();
      send({ type: 'complete', ...finalProgress, isIndexing: false });

      // 强制同步保存数据库，确保 debounce 的异步保存不会被子进程退出打断
      indexer.flushDatabase();
      process.exit(0);
    } catch (error) {
      const finalProgress = indexer.getProgress();
      send({
        type: 'error',
        ...finalProgress,
        isIndexing: false,
        message: error instanceof Error ? error.message : String(error)
      });
      process.exit(1);
    }
  }
});
