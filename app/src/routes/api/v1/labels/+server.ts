import { CreateLabel } from '$lib/server/api-schemas';
import { actorOf, api, created, readBody } from '$lib/server/api';
import { db } from '$lib/server/db';
import { createLabel, listLabels } from '$lib/server/services/labels';

export const GET = api((event) => listLabels(db, actorOf(event)));

export const POST = api(async (event) =>
	created(createLabel(db, actorOf(event), await readBody(event, CreateLabel)))
);
