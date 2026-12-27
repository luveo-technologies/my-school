'use client';
import { create } from 'zustand';
import type { Course, Folder, Scene } from '@/types';
import { db, newId } from '@/lib/storage/db';
import { nextCover } from '@/lib/tone';

interface Store {
  ready: boolean;
  courses: Course[];
  folders: Folder[];
  /** Reads the saved lessons once. `again` reads them after new ones came from the server. */
  load: (again?: boolean) => Promise<void>;
  save: (course: Course) => Promise<void>;
  patchScene: (courseId: string, scene: Scene) => Promise<void>;
  remove: (id: string) => Promise<void>;
  addFolder: (name: string) => Promise<Folder>;
  renameFolder: (id: string, name: string) => Promise<void>;
  removeFolder: (id: string) => Promise<void>;
  move: (id: string, folderId: string | null) => Promise<void>;
}
/** When the server voice was tested with a lesson on the preview address. */
const TESTED = [Date.UTC(2026, 11, 24, 13, 30), Date.UTC(2026, 11, 24, 13, 40)];
let loading: Promise<void> | null = null;
export const useLibrary = create<Store>()((set, get) => ({
  ready: false,
  courses: [],
  folders: [],
  load: (again) =>
    (loading = (!again && loading) || (async () => {
      const [saved, folders] = await Promise.all([db.courses.toArray(), db.folders.orderBy('createdAt').toArray()]);
      // Older versions came with demo lessons, and one test lesson was synced to browsers. They are taken out here.
      const demo = (c: Course) => c.id.startsWith('starter-') || (c.prompt === 'linear equations' && c.engine === 'built-in' && c.createdAt > TESTED[0] && c.createdAt < TESTED[1]);
      await db.courses.bulkDelete(saved.filter(demo).map((c) => c.id));
      set({ courses: saved.filter((c) => !demo(c)).sort((a, b) => b.updatedAt - a.updatedAt), folders, ready: true });
    })()),
  save: async (course) => {
    const old = get().courses.find((c) => c.id === course.id);
    const found = course.scenes.flatMap((scene) => scene.content?.type === 'slide' ? scene.content.elements.flatMap((e) => e.type === 'image' && e.source ? [e.source] : []) : []);
    const sources = [...new Map([...(course.sources ?? []), ...found].map((source) => [source.url, source])).values()];
    const row = { ...course, ...(sources.length ? { sources } : {}), cover: course.cover ?? (old ? old.cover : nextCover(get().courses)), updatedAt: Date.now() };
    set((s) => ({ courses: s.courses.some((c) => c.id === row.id) ? s.courses.map((c) => (c.id === row.id ? row : c)) : [row, ...s.courses] }));
    await db.courses.put(row);
  },
  patchScene: async (courseId, scene) => {
    const course = get().courses.find((c) => c.id === courseId);
    if (!course) return;
    await get().save({ ...course, scenes: course.scenes.map((s) => (s.id === scene.id ? scene : s)) });
  },
  remove: async (id) => {
    set((s) => ({ courses: s.courses.filter((c) => c.id !== id) }));
    await db.courses.delete(id);
  },
  addFolder: async (name) => {
    const folder = { id: newId('d'), name, createdAt: Date.now() };
    set((s) => ({ folders: [...s.folders, folder] }));
    await db.folders.put(folder);
    return folder;
  },
  renameFolder: async (id, name) => {
    set((s) => ({ folders: s.folders.map((f) => (f.id === id ? { ...f, name } : f)) }));
    await db.folders.update(id, { name });
  },
  removeFolder: async (id) => {
    const inside = get().courses.filter((c) => c.folderId === id);
    set((s) => ({ folders: s.folders.filter((f) => f.id !== id), courses: s.courses.map((c) => (c.folderId === id ? { ...c, folderId: null } : c)) }));
    await db.folders.delete(id);
    await Promise.all(inside.map((c) => db.courses.put({ ...c, folderId: null })));
  },
  move: async (id, folderId) => {
    const course = get().courses.find((c) => c.id === id);
    if (course) await get().save({ ...course, folderId });
  },
}));
