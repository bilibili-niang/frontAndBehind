import { query as dbQuery, execute as dbExecute } from '@behind/common';

export interface FavoriteItem {
  id: number;
  type: string;
  name: string;
  path?: string;
  query?: string;
  icon?: string;
  color?: string;
  sort_order?: number;
  created_at: string;
}

export class FavoriteRepository {
  async findAll(): Promise<FavoriteItem[]> {
    const rows = await dbQuery<any>(
      `SELECT id, type, name, path, query, icon, color, sort_order, created_at
       FROM file_favorites
       ORDER BY sort_order ASC, created_at DESC`,
      [],
      { poolName: 'fm-default' }
    );
    return rows.map((row: any) => ({
      id: Number(row.id),
      type: String(row.type),
      name: String(row.name),
      path: row.path || undefined,
      query: row.query || undefined,
      icon: row.icon || undefined,
      color: row.color || undefined,
      sort_order: Number(row.sort_order || 0),
      created_at: String(row.created_at)
    }));
  }

  async create(favorite: {
    type: 'folder' | 'search' | 'file';
    name: string;
    path?: string;
    query?: string;
  }): Promise<FavoriteItem> {
    const result = await dbExecute(
      `INSERT INTO file_favorites (type, name, path, query, icon, color, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'folder', '#1976D2', 0, NOW(), NOW())`,
      [
        favorite.type,
        favorite.name,
        favorite.path || null,
        favorite.query || null
      ],
      { poolName: 'fm-default' }
    );

    const newId = Number(result.insertId);
    return this.findById(newId);
  }

  async update(id: number, updates: {
    name?: string;
    path?: string;
    type?: 'folder' | 'search' | 'file';
  }): Promise<number> {
    const fields = [];
    const values = [];

    if (updates.name !== undefined) {
      fields.push('name = ?');
      values.push(updates.name);
    }
    if (updates.path !== undefined) {
      fields.push('path = ?');
      values.push(updates.path);
    }
    if (updates.type !== undefined) {
      fields.push('type = ?');
      values.push(updates.type);
    }

    if (fields.length === 0) return 0;

    fields.push('updated_at = NOW()');
    values.push(id);

    const result = await dbExecute(
      `UPDATE file_favorites SET ${fields.join(', ')} WHERE id = ?`,
      values,
      { poolName: 'fm-default' }
    );

    return Number(result.affectedRows || 0);
  }

  async deleteOne(id: number): Promise<number> {
    const result = await dbExecute(
      'DELETE FROM file_favorites WHERE id = ?',
      [id],
      { poolName: 'fm-default' }
    );
    return Number(result.affectedRows || 0);
  }

  private async findById(id: number): Promise<FavoriteItem> {
    const row = await dbQuery<any>(
      `SELECT id, type, name, path, query, icon, color, sort_order, created_at
       FROM file_favorites
       WHERE id = ?`,
      [id],
      { poolName: 'fm-default' }
    );

    if (!row || row.length === 0) {
      throw new Error(`Favorite not found with id ${id}`);
    }

    const r = row[0];
    return {
      id: Number(r.id),
      type: String(r.type),
      name: String(r.name),
      path: r.path || undefined,
      query: r.query || undefined,
      icon: r.icon || undefined,
      color: r.color || undefined,
      sort_order: Number(r.sort_order || 0),
      created_at: String(r.created_at)
    };
  }
}
