import { Sequelize } from 'sequelize-typescript';
import * as process from 'node:process';
import File from '../schema/file';
import FileContent from '../schema/fileContent';
import FileFavorite from '../schema/fileFavorite';
import FileAccessHistory from '../schema/fileAccessHistory';
import AppConfig from '../schema/appConfig';
import WindowState from '../schema/windowState';
import FileOpenConfig from '../schema/fileOpenConfig';
import QrcodeConfig from '../schema/qrcodeConfig';
import RecycleBinConfig from '../schema/recycleBinConfig';
import IndexExcludeRule from '../schema/indexExcludeRule';
import SearchHistory from '../schema/searchHistory';
import DebugLog from '../schema/debugLog';
import DevErrorLog from '../schema/devErrorLog';
import CalculatorHistory from '../schema/calculatorHistory';
import QrcodeHistory from '../schema/qrcodeHistory';
import Countdown from '../schema/countdown';
import MockRoute from '../schema/mockRoute';
import ApiDoc from '../schema/apiDoc';
import NotificationMessage from '../schema/notificationMessage';
import FileThumbnail from '../schema/fileThumbnail';
import FileShare from '../schema/fileShare';
import UploadStatus from '../schema/uploadStatus';

let seq: Sequelize | null = null;

export function initSequelize() {
  if (seq) {
    return seq;
  }
  
  seq = new Sequelize(
    process.env.FM_DB_NAME || 'superutils_file_manager',
    process.env.FM_DB_USER || 'root',
    process.env.FM_DB_PASSWORD || '',
    {
      dialect: 'mysql',
      host: process.env.FM_DB_HOST || '127.0.0.1',
      port: Number(process.env.FM_DB_PORT) || 3306,
      logging: process.env.NODE_ENV === 'development' ? console.log : false,
      models: [
        File,
        FileContent,
        FileFavorite,
        FileAccessHistory,
        AppConfig,
        WindowState,
        FileOpenConfig,
        QrcodeConfig,
        RecycleBinConfig,
        IndexExcludeRule,
        SearchHistory,
        DebugLog,
        DevErrorLog,
        CalculatorHistory,
        QrcodeHistory,
        Countdown,
        MockRoute,
        ApiDoc,
        NotificationMessage,
        FileThumbnail,
        FileShare,
        UploadStatus
      ],
      define: {
        freezeTableName: true,
        timestamps: true,
        underscored: true,
        paranoid: true,  // 启用软删除，删除时设置 deletedAt 而非真正删除
      },
    }
  );

  return seq;
}

export default initSequelize;
