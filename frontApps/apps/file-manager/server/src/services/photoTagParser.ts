import path from 'path';

export interface ParsedTags {
  author?: string;
  collection?: string;
  generalTags: string[];
}

/**
 * 写真文件夹名解析器
 * 支持常见的写真文件夹命名格式解析
 *
 * 常见格式：
 * - [作者名] 作品名
 * - 作者名 - 作品名
 * - 作者名_作品名
 * - [合集名] 作者名 - 作品名
 * - 作者名 - 作品名 [标签1][标签2]
 */
export class PhotoTagParser {
  /**
   * 解析文件夹名，提取标签信息
   */
  parseFolderName(folderName: string): ParsedTags {
    const result: ParsedTags = {
      generalTags: []
    };

    // 清理文件夹名
    const cleanName = folderName.trim();

    // 尝试匹配 [作者名] 开头的格式
    const bracketAuthorMatch = cleanName.match(/^\[([^\]]+)\]\s*(.+)$/);
    if (bracketAuthorMatch) {
      result.author = bracketAuthorMatch[1].trim();
      const remaining = bracketAuthorMatch[2].trim();
      this.parseRemaining(remaining, result);
      return result;
    }

    // 尝试匹配 [合集名] [作者名] 作品名 格式
    const collectionMatch = cleanName.match(/^(\[[^\]]+\])\s*\[([^\]]+)\]\s*(.+)$/);
    if (collectionMatch) {
      result.collection = collectionMatch[1].replace(/\[|\]/g, '').trim();
      result.author = collectionMatch[2].trim();
      const remaining = collectionMatch[3].trim();
      this.parseRemaining(remaining, result);
      return result;
    }

    // 尝试匹配 作者名 - 作品名 格式
    const dashMatch = cleanName.match(/^([^-]+)\s+-\s+(.+)$/);
    if (dashMatch) {
      result.author = dashMatch[1].trim();
      const remaining = dashMatch[2].trim();
      this.parseRemaining(remaining, result);
      return result;
    }

    // 尝试匹配 作者名_作品名 格式
    const underscoreMatch = cleanName.match(/^([^_]+)_(.+)$/);
    if (underscoreMatch) {
      result.author = underscoreMatch[1].trim();
      const remaining = underscoreMatch[2].trim();
      this.parseRemaining(remaining, result);
      return result;
    }

    // 无法识别特定格式，将整个文件夹名作为作品名/标签
    result.generalTags.push(cleanName);

    return result;
  }

  /**
   * 解析剩余部分（作品名和标签）
   */
  private parseRemaining(remaining: string, result: ParsedTags): void {
    // 提取方括号中的标签 [标签1][标签2]
    const tagMatches = remaining.match(/\[([^\]]+)\]/g);
    if (tagMatches) {
      for (const match of tagMatches) {
        const tag = match.replace(/\[|\]/g, '').trim();
        if (tag) {
          result.generalTags.push(tag);
        }
      }
    }

    // 移除标签后的作品名
    const title = remaining.replace(/\[[^\]]+\]/g, '').trim();
    if (title) {
      result.generalTags.unshift(title); // 作品名放在最前面
    }
  }

  /**
   * 从文件路径中提取文件夹名
   */
  extractFolderName(filePath: string): string {
    return path.basename(path.dirname(filePath));
  }

  /**
   * 批量解析文件夹名
   */
  parseBatch(folderNames: string[]): Map<string, ParsedTags> {
    const result = new Map<string, ParsedTags>();
    for (const name of folderNames) {
      result.set(name, this.parseFolderName(name));
    }
    return result;
  }

  /**
   * 获取所有唯一的标签
   */
  extractAllTags(parsed: ParsedTags): string[] {
    const tags: string[] = [];

    if (parsed.author) {
      tags.push(parsed.author);
    }

    if (parsed.collection) {
      tags.push(parsed.collection);
    }

    tags.push(...parsed.generalTags);

    return [...new Set(tags)]; // 去重
  }
}

// 导出单例
export const photoTagParser = new PhotoTagParser();
