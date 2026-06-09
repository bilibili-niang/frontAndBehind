import { FileRecord, SearchOptions, IndexStats } from '../types';

class BTreeNode {
  keys: string[];
  children: BTreeNode[];
  isLeaf: boolean;

  constructor(isLeaf: boolean) {
    this.keys = [];
    this.children = [];
    this.isLeaf = isLeaf;
  }
}

class BTree {
  private root: BTreeNode;
  private t: number;

  constructor(t: number = 3) {
    this.root = new BTreeNode(true);
    this.t = t;
  }

  insert(key: string, value: FileRecord): void {
    const root = this.root;
    if (root.keys.length === 2 * this.t - 1) {
      const newRoot = new BTreeNode(false);
      this.root = newRoot;
      newRoot.children.push(root);
      this.splitChild(newRoot, 0);
      this.insertNonFull(newRoot, key, value);
    } else {
      this.insertNonFull(root, key, value);
    }
  }

  private insertNonFull(node: BTreeNode, key: string, value: FileRecord): void {
    let i = node.keys.length - 1;
    if (node.isLeaf) {
      while (i >= 0 && key < node.keys[i]) {
        node.keys[i + 1] = node.keys[i];
        i--;
      }
      node.keys[i + 1] = key;
    } else {
      while (i >= 0 && key < node.keys[i]) {
        i--;
      }
      i++;
      if (node.children[i].keys.length === 2 * this.t - 1) {
        this.splitChild(node, i);
        if (key > node.keys[i]) {
          i++;
        }
      }
      this.insertNonFull(node.children[i], key, value);
    }
  }

  private splitChild(parent: BTreeNode, index: number): void {
    const t = this.t;
    const child = parent.children[index];
    const newChild = new BTreeNode(child.isLeaf);

    for (let j = 0; j < t - 1; j++) {
      newChild.keys[j] = child.keys[j + t];
    }

    if (!child.isLeaf) {
      for (let j = 0; j < t; j++) {
        newChild.children[j] = child.children[j + t];
      }
    }

    child.keys.length = t - 1;

    for (let j = parent.keys.length; j > index; j--) {
      parent.keys[j] = parent.keys[j - 1];
    }
    parent.keys[index] = child.keys[t - 1];

    for (let j = parent.children.length; j > index + 1; j--) {
      parent.children[j] = parent.children[j - 1];
    }
    parent.children[index + 1] = newChild;
  }

  search(prefix: string): string[] {
    const results: string[] = [];
    this.searchPrefix(this.root, prefix, results);
    return results;
  }

  private searchPrefix(node: BTreeNode, prefix: string, results: string[]): void {
    let i = 0;
    while (i < node.keys.length && prefix > node.keys[i]) {
      i++;
    }

    if (!node.isLeaf) {
      for (let j = i; j < node.children.length; j++) {
        this.searchPrefix(node.children[j], prefix, results);
      }
    }

    for (let j = i; j < node.keys.length; j++) {
      if (node.keys[j].startsWith(prefix)) {
        results.push(node.keys[j]);
      }
    }
  }
}

class TrieNode {
  children: Map<string, TrieNode>;
  isEnd: boolean;
  fileIds: Set<string>;

  constructor() {
    this.children = new Map();
    this.isEnd = false;
    this.fileIds = new Set();
  }
}

class PrefixTree {
  private root: TrieNode;

  constructor() {
    this.root = new TrieNode();
  }

  insert(fileName: string, fileId: string): void {
    let node = this.root;
    for (const char of fileName.toLowerCase()) {
      if (!node.children.has(char)) {
        node.children.set(char, new TrieNode());
      }
      node = node.children.get(char)!;
    }
    node.isEnd = true;
    node.fileIds.add(fileId);
  }

  remove(fileName: string, fileId: string): void {
    let node = this.root;
    for (const char of fileName.toLowerCase()) {
      if (!node.children.has(char)) return;
      node = node.children.get(char)!;
    }
    node.fileIds.delete(fileId);
  }

  search(query: string): Set<string> {
    const results = new Set<string>();
    const queryLower = query.toLowerCase();
    this.searchTrie(this.root, queryLower, '', results);
    return results;
  }

  private searchTrie(node: TrieNode, query: string, current: string, results: Set<string>): void {
    if (query.length === 0) {
      this.collectAll(node, results);
      return;
    }

    const firstChar = query[0];
    if (node.children.has(firstChar)) {
      this.searchTrie(node.children.get(firstChar)!, query.slice(1), current + firstChar, results);
    }
  }

  private collectAll(node: TrieNode, results: Set<string>): void {
    if (node.isEnd) {
      node.fileIds.forEach(id => results.add(id));
    }
    for (const child of node.children.values()) {
      this.collectAll(child, results);
    }
  }
}

export class MemoryIndex {
  private fileMap: Map<string, FileRecord> = new Map();
  private extensionMap: Map<string, Set<string>> = new Map();
  private btree: BTree = new BTree();
  private prefixTree: PrefixTree = new PrefixTree();
  private excludeRules: string[] = [];

  setExcludeRules(rules: string[]): void {
    this.excludeRules = rules;
  }

  private shouldExclude(filePath: string): boolean {
    const normalizedPath = filePath.toLowerCase();
    return this.excludeRules.some(rule => normalizedPath.includes(rule.toLowerCase()));
  }

  add(file: FileRecord): void {
    if (this.shouldExclude(file.path)) return;

    this.fileMap.set(file.id, file);
    this.btree.insert(file.name.toLowerCase(), file);
    this.prefixTree.insert(file.name, file.id);

    if (!this.extensionMap.has(file.extension)) {
      this.extensionMap.set(file.extension, new Set());
    }
    this.extensionMap.get(file.extension)!.add(file.id);
  }

  addBatch(files: FileRecord[]): void {
    for (const file of files) {
      this.add(file);
    }
  }

  remove(fileId: string): void {
    const file = this.fileMap.get(fileId);
    if (!file) return;

    this.fileMap.delete(fileId);
    this.prefixTree.remove(file.name, fileId);

    const extSet = this.extensionMap.get(file.extension);
    if (extSet) {
      extSet.delete(fileId);
      if (extSet.size === 0) {
        this.extensionMap.delete(file.extension);
      }
    }
  }

  removeByPath(filePath: string): void {
    for (const [id, file] of this.fileMap) {
      const fullPath = `${file.path}/${file.name}`;
      if (fullPath === filePath || filePath.startsWith(file.path)) {
        this.remove(id);
      }
    }
  }

  update(file: FileRecord): void {
    this.remove(file.id);
    this.add(file);
  }

  search(query: string, options?: SearchOptions): FileRecord[] {
    const startTime = Date.now();
    const limit = options?.limit ?? 50;
    const offset = options?.offset ?? 0;

    const matchingIds = this.prefixTree.search(query);
    let results: FileRecord[] = [];

    for (const id of matchingIds) {
      const file = this.fileMap.get(id);
      if (file) {
        if (options?.extensions && options.extensions.length > 0) {
          if (!options.extensions.includes(file.extension)) continue;
        }
        if (options?.minSize !== undefined && file.size < options.minSize) continue;
        if (options?.maxSize !== undefined && file.size > options.maxSize) continue;
        results.push(file);
      }
    }

    if (options?.sortBy) {
      results.sort((a, b) => {
        const order = options?.sortOrder === 'desc' ? -1 : 1;
        switch (options.sortBy) {
          case 'name':
            return a.name.localeCompare(b.name) * order;
          case 'size':
            return (a.size - b.size) * order;
          case 'modifiedTime':
            return (a.modifiedTime - b.modifiedTime) * order;
          default:
            return 0;
        }
      });
    } else {
      results.sort((a, b) => b.modifiedTime - a.modifiedTime);
    }

    const sliced = results.slice(offset, offset + limit);

    return sliced;
  }

  getById(id: string): FileRecord | undefined {
    return this.fileMap.get(id);
  }

  getByExtension(extension: string): FileRecord[] {
    const ids = this.extensionMap.get(extension.toLowerCase()) || new Set();
    const results: FileRecord[] = [];
    for (const id of ids) {
      const file = this.fileMap.get(id);
      if (file) results.push(file);
    }
    return results;
  }

  getStats(): IndexStats {
    let totalSize = 0;
    const extensionStats: Record<string, number> = {};

    for (const file of this.fileMap.values()) {
      totalSize += file.size;
      extensionStats[file.extension] = (extensionStats[file.extension] || 0) + 1;
    }

    return {
      totalFiles: this.fileMap.size,
      totalSize,
      indexSize: JSON.stringify(this.fileMap).length,
      extensionStats
    };
  }

  getAll(): FileRecord[] {
    return Array.from(this.fileMap.values());
  }

  clear(): void {
    this.fileMap.clear();
    this.extensionMap.clear();
    this.btree = new BTree();
    this.prefixTree = new PrefixTree();
  }

  getCount(): number {
    return this.fileMap.size;
  }
}
