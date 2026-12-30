import { and, asc, eq, inArray, or } from 'drizzle-orm';
import type { Db } from '../db/client';
import { labels } from '../db/schema';
import { ConflictError, NotFoundError, ValidationError } from '../errors';
import { householdOwnerId, type Actor } from './access';

export type Label = typeof labels.$inferSelect;

// Every household has labels of its own: only its members may list, change or
// delete them. Someone else's label shows on the cards they share and nowhere
// else, and to everybody outside the household it answers NotFound.
export function createLabel(db: Db, actor: Actor, args: { name: string; color: string }): Label {
	if (!args.name.trim()) throw new ValidationError('label name must not be empty');
	if (!args.color.trim()) throw new ValidationError('label color must not be empty');
	try {
		return db
			.insert(labels)
			.values({ name: args.name, color: args.color, ownerId: householdOwnerId(actor) })
			.returning()
			.get();
	} catch (e) {
		if ((e as { code?: string }).code === 'SQLITE_CONSTRAINT_UNIQUE') {
			throw new ConflictError(`label '${args.name}' already exists`);
		}
		throw e;
	}
}

/**
 * The household's own labels, plus those named in `usedIds`: the ones on cards
 * the caller has already checked the actor may read.
 */
export function listLabels(db: Db, actor: Actor, usedIds: string[] = []): Label[] {
	return db
		.select()
		.from(labels)
		.where(
			or(eq(labels.ownerId, householdOwnerId(actor)), inArray(labels.id, [...new Set(usedIds)]))
		)
		.orderBy(asc(labels.name))
		.all();
}

export function updateLabel(
	db: Db,
	actor: Actor,
	id: string,
	patch: { name?: string; color?: string }
): Label {
	if (patch.name !== undefined && !patch.name.trim()) {
		throw new ValidationError('label name must not be empty');
	}
	try {
		const updated = db.update(labels).set(patch).where(ownLabel(actor, id)).returning().get();
		if (!updated) throw new NotFoundError('label');
		return updated;
	} catch (e) {
		if ((e as { code?: string }).code === 'SQLITE_CONSTRAINT_UNIQUE') {
			throw new ConflictError(`label '${patch.name}' already exists`);
		}
		throw e;
	}
}

/** Hard delete; card_labels rows cascade away. */
export function deleteLabel(db: Db, actor: Actor, id: string): void {
	const deleted = db.delete(labels).where(ownLabel(actor, id)).returning().get();
	if (!deleted) throw new NotFoundError('label');
}

function ownLabel(actor: Actor, id: string) {
	return and(eq(labels.id, id), eq(labels.ownerId, householdOwnerId(actor)));
}
