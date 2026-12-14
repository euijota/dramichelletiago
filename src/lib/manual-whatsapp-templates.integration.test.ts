// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";

it("adds manual templates without changing existing automation, RLS, or saved drafts", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create type public.template_type as enum ('booking_confirmation', 'post_appointment', 'custom');
      create table public.message_templates (
        name text primary key, type public.template_type not null, body text not null,
        is_default boolean not null default false, is_active boolean not null default true
      );
      alter table public.message_templates enable row level security;
      insert into public.message_templates values ('Reserva original','booking_confirmation','Não mudar',true,true);
    `);
    const sql = await readFile(
      "supabase/migrations/20261214022500_manual_whatsapp_templates.sql",
      "utf8",
    );
    await db.exec(sql);
    await db.exec(sql);
    await db.exec(`
      insert into public.message_templates (name,type,body,quick_whatsapp_key) values
        ('Rascunho','booking_confirmation','Manual','manual'),
        ('Falta','custom','Link','pos_falta');
    `);
    expect(
      (
        await db.query(`
      select name, body, is_default from public.message_templates
      where type = 'booking_confirmation' and is_active and quick_whatsapp_key is null
    `)
      ).rows,
    ).toEqual([{ name: "Reserva original", body: "Não mudar", is_default: true }]);
    await expect(
      db.exec(`
      insert into public.message_templates (name,type,body,quick_whatsapp_key)
      values ('Inválido','post_appointment','X','pos_falta')
    `),
    ).rejects.toThrow();
    expect(
      (await db.query(`select relrowsecurity from pg_class where relname = 'message_templates'`))
        .rows,
    ).toEqual([{ relrowsecurity: true }]);
  } finally {
    await db.close();
  }
});
