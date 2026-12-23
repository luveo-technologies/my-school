import { z } from 'zod';
import { fail, readBody } from '@/lib/ai/guard';
import { database } from '@/lib/server/database';

/** Optional shared library. Without DATABASE_URL courses stay in the browser and this route says so. */
const none = () => Response.json({ error: 'No shared database is set up. Courses are saved in this browser.' }, { status: 501 });

export async function GET(request: Request) {
  const db = database();
  if (!db) return none();
  try {
    const id = new URL(request.url).searchParams.get('id');
    if (id) {
      const { rows } = await (await db).query('select body from my_school_courses where id = $1', [id]);
      return rows[0] ? Response.json({ course: rows[0].body }) : Response.json({ error: 'That course is not in the shared library.' }, { status: 404 });
    }
    const { rows } = await (await db).query('select id, title, updated_at from my_school_courses order by updated_at desc limit 200');
    return Response.json({ courses: rows.map((r) => ({ id: r.id, title: r.title, updatedAt: Number(r.updated_at) })) });
  } catch (error) {
    return fail(error, 500);
  }
}
export async function POST(request: Request) {
  const db = database();
  if (!db) return none();
  const body = await readBody(request, z.object({ course: z.looseObject({ id: z.string().max(120), title: z.string().max(300), updatedAt: z.number(), scenes: z.array(z.unknown()) }) }), 20);
  if ('error' in body) return body.error;
  try {
    const { course } = body.data;
    await (await db).query('insert into my_school_courses (id, title, body, updated_at) values ($1, $2, $3, $4) on conflict (id) do update set title = $2, body = $3, updated_at = $4 where my_school_courses.updated_at <= $4', [course.id, course.title, JSON.stringify(course), course.updatedAt]);
    return Response.json({ ok: true });
  } catch (error) {
    return fail(error, 500);
  }
}
