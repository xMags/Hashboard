import { PatchLabel } from '$lib/server/api-schemas';
import { actorOf, api, readBody } from '$lib/server/api';
import { db } from '$lib/server/db';
import { deleteLabel, updateLabel } from '$lib/server/services/labels';

export const PATCH = api(async (event) =>
	updateLabel(db, actorOf(event), event.params.id!, await readBody(event, PatchLabel))
);

export const DELETE = api((event) => {
	deleteLabel(db, actorOf(event), event.params.id!);
});
