'use client';
import { create } from 'zustand';

/** Panels that can be opened from anywhere. */
export const useUi = create<{ calculator: boolean; palette: boolean; pocket: boolean; research: boolean; online: boolean }>()(() => ({ calculator: false, palette: false, pocket: false, research: false, online: true }));
