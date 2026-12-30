import { describe, expect, it } from 'vitest';
import { GUEST_PRINCIPAL_ID } from '../../constants';
import { testDb } from '../db/testing';
import { ConflictError, NotFoundError } from '../errors';
import { createBoard, updateBoard } from './boards';
import { addLabelToCard, createCard, listCardLabels, removeLabelFromCard } from './cards';
import { createColumn } from './columns';
import { createLabel, deleteLabel, listLabels, updateLabel } from './labels';
import { createAgent, ensureHumanFromOidc, getPrincipal } from './principals';

function setup() {
	const db = testDb();
	const alice = ensureHumanFromOidc(db, {
		subject: 'alice',
		email: 'alice@example.com',
		displayName: 'Alice'
	});
	const bob = ensureHumanFromOidc(db, {
		subject: 'bob',
		email: 'bob@example.com',
		displayName: 'Bob'
	});
	const board = createBoard(db, alice, { name: 'project' });
	const column = createColumn(db, alice, { boardId: board.id, name: 'todo' });
	const card = createCard(db, alice, { title: 'one', columnId: column.id });
	const label = createLabel(db, alice, { name: 'bug', color: 'red' });
	addLabelToCard(db, alice, card.id, label.id);
	return { db, alice, bob, board, column, card, label };
}

describe('label ownership', () => {
	it('lists a label to its household only, agents included', () => {
		const { db, alice, bob, label } = setup();
		const agent = createAgent(db, alice, { displayName: 'helper' });
		const guest = getPrincipal(db, GUEST_PRINCIPAL_ID);

		expect(listLabels(db, alice).map((l) => l.id)).toEqual([label.id]);
		expect(listLabels(db, agent).map((l) => l.id)).toEqual([label.id]);
		expect(listLabels(db, bob)).toEqual([]);
		expect(listLabels(db, guest)).toEqual([]);
	});

	it('gives labels an agent makes to its owner', () => {
		const { db, alice } = setup();
		const agent = createAgent(db, alice, { displayName: 'helper' });
		const label = createLabel(db, agent, { name: 'audio', color: 'green' });
		expect(label.ownerId).toBe(alice.id);
	});

	it('hides a label from outsiders who try to change or delete it', () => {
		const { db, alice, bob, card, label } = setup();
		expect(() => updateLabel(db, bob, label.id, { name: 'taken' })).toThrowError(NotFoundError);
		expect(() => deleteLabel(db, bob, label.id)).toThrowError(NotFoundError);

		expect(listLabels(db, alice)).toEqual([label]);
		expect(listCardLabels(db, alice, card.id)).toEqual([label.id]);
	});

	it('keeps names unique within a household, not across them', () => {
		const { db, alice, bob } = setup();
		expect(createLabel(db, bob, { name: 'bug', color: 'blue' }).ownerId).toBe(bob.id);
		expect(() => createLabel(db, alice, { name: 'bug', color: 'blue' })).toThrowError(
			ConflictError
		);
	});
});

describe('labels on shared boards', () => {
	it('lets people sharing a board use the labels on it, and no others', () => {
		const { db, alice, bob, board, column, label } = setup();
		const unused = createLabel(db, alice, { name: 'private name', color: 'blue' });
		updateBoard(db, alice, board.id, { visibility: 'link-write' });
		const card = createCard(db, bob, { title: 'two', columnId: column.id });

		addLabelToCard(db, bob, card.id, label.id);
		expect(listCardLabels(db, bob, card.id)).toEqual([label.id]);
		expect(() => addLabelToCard(db, bob, card.id, unused.id)).toThrowError(NotFoundError);
		expect(listLabels(db, bob, [label.id]).map((l) => l.name)).toEqual(['bug']);
	});

	it("refuses someone else's label on a card of one's own", () => {
		const { db, bob, label } = setup();
		const loose = createCard(db, bob, { title: 'mine' });
		expect(() => addLabelToCard(db, bob, loose.id, label.id)).toThrowError(NotFoundError);
	});

	it("does not reveal a private board's labels to someone sharing one card", () => {
		const { db, alice, bob, column, label } = setup();
		const shared = createCard(db, alice, {
			title: 'shared',
			columnId: column.id,
			visibility: 'link-write'
		});
		expect(() => addLabelToCard(db, bob, shared.id, label.id)).toThrowError(NotFoundError);

		addLabelToCard(db, alice, shared.id, label.id);
		removeLabelFromCard(db, bob, shared.id, label.id);
		expect(listCardLabels(db, alice, shared.id)).toEqual([]);
	});
});
