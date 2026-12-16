import { supabaseClient } from '@/plugins/supabase';
import { catalog } from '@/catalog';
import type { CorrectionStatus } from '@/corrections/api';

const NOT_CONFIGURED = 'The place store is not configured.';

/** What an admin can set on a dam. */
export type DamField = 'since' | 'barrier';

/** The words for each field, as the dam's card has them. */
export const FIELD_LABELS: Record<DamField, string> = {
  since: 'Year built',
  barrier: 'River barrier',
};

/** The years an edit accepts, as `dam_edits` does. */
export const FIRST_DAM_YEAR = 1;
export const LAST_DAM_YEAR = 2100;

/** The dam an edit is for: what its card shows, and where it was clicked. */
export interface DamTarget {
  damId: string;
  name: string | null;
  since: number | null;
  barrier: string;
  lon: number;
  lat: number;
}

/** One changed field of a dam, as the form sends it. */
export interface DamEditInput {
  dam: DamTarget;
  field: DamField;
  value: string;
  sourceUrl: string | null;
  note: string | null;
  approve: boolean;
}

/** A stored edit, as the review list reads it. */
export interface StoredDamEdit {
  id: string;
  damId: string;
  name: string | null;
  field: DamField;
  value: string;
  /** What an approved edit replaced, else what the dam has now. */
  oldValue: string | null;
  sourceUrl: string | null;
  note: string | null;
  lon: number;
  lat: number;
  status: CorrectionStatus;
  reviewNote: string | null;
  createdAt: string;
  reviewedAt: string | null;
}

/** One page of dam edits. */
export type DamEditPage =
  | { status: 'ok'; edits: StoredDamEdit[]; total: number }
  | { status: 'error'; message: string };

interface DamEditRow {
  id: string;
  dam_id: string;
  name: string | null;
  field: DamField;
  value: string;
  old_value: string | null;
  source_url: string | null;
  note: string | null;
  lon: number;
  lat: number;
  review_status: CorrectionStatus;
  review_note: string | null;
  created_at: string;
  reviewed_at: string | null;
  total_count: number;
}

/** The barrier classes with the words the dam's card uses, in its order. */
export function barrierOptions(): { value: string; label: string }[] {
  const values =
    catalog.layers
      .flatMap(layer => layer.tiles.features ?? [])
      .find(part => part.card.record === 'dams')
      ?.card.rows.find(row => row.property === 'barrier')?.values ?? {};
  return Object.entries(values).map(([value, label]) => ({ value, label }));
}

/**
 * A stored value in words.
 * @param field - The field.
 * @param value - The value, or null when the dam has none.
 */
export function damValueText(field: DamField, value: string | null): string {
  if (field === 'since') return value ?? 'Not dated';
  const option = barrierOptions().find(entry => entry.value === value);
  return option?.label ?? value ?? 'Not known';
}

/**
 * Store an edit, approved at once when asked.
 * @param input - The edit.
 * @returns Null when saved, or the error message.
 */
export async function submitDamEdit(
  input: DamEditInput
): Promise<string | null> {
  const supabase = supabaseClient();
  if (!supabase) return NOT_CONFIGURED;
  const { error } = await supabase.rpc('submit_dam_edit', {
    p_dam_id: input.dam.damId,
    p_field: input.field,
    p_value: input.value,
    p_source_url: input.sourceUrl,
    p_note: input.note,
    p_lon: input.dam.lon,
    p_lat: input.dam.lat,
    p_barrier_shown: input.dam.barrier,
    p_approve: input.approve,
  });
  return error ? error.message : null;
}

/**
 * Read dam edits with any of the statuses, newest first.
 * @param statuses - The statuses to list.
 * @param limit - At most this many, up to 1000.
 * @param offset - Rows to skip.
 */
export async function loadDamEdits(
  statuses: CorrectionStatus[],
  limit: number,
  offset = 0
): Promise<DamEditPage> {
  const supabase = supabaseClient();
  if (!supabase) return { status: 'error', message: NOT_CONFIGURED };
  const { data, error } = await supabase.rpc('admin_dam_edit_list', {
    p_statuses: statuses,
    p_limit: limit,
    p_offset: offset,
  });
  if (error) return { status: 'error', message: error.message };
  const rows = (data ?? []) as DamEditRow[];
  return {
    status: 'ok',
    total: rows.length ? Number(rows[0].total_count) : 0,
    edits: rows.map(row => ({
      id: row.id,
      damId: row.dam_id,
      name: row.name,
      field: row.field,
      value: row.value,
      oldValue: row.old_value,
      sourceUrl: row.source_url,
      note: row.note,
      lon: row.lon,
      lat: row.lat,
      status: row.review_status,
      reviewNote: row.review_note,
      createdAt: row.created_at,
      reviewedAt: row.reviewed_at,
    })),
  };
}

/**
 * Approve or reject a dam edit, or set it back to submitted.
 * @param id - The edit.
 * @param status - The new status.
 * @param note - A review note, or null.
 * @returns Null when saved, or the error message.
 */
export async function reviewDamEdit(
  id: string,
  status: CorrectionStatus,
  note: string | null
): Promise<string | null> {
  const supabase = supabaseClient();
  if (!supabase) return NOT_CONFIGURED;
  const { error } = await supabase.rpc('review_dam_edit', {
    p_id: id,
    p_status: status,
    p_note: note,
  });
  return error ? error.message : null;
}

/** An approved edit, as everyone reads it. */
export interface ApprovedDamEdit {
  dam_id: string;
  field: DamField;
  value: string;
}

/** Read the approved edits, or null when they cannot be read. */
export async function loadApprovedDamEdits(): Promise<
  ApprovedDamEdit[] | null
> {
  const supabase = supabaseClient();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('approved_dam_edits');
  return error ? null : ((data ?? []) as ApprovedDamEdit[]);
}
