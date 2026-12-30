DROP INDEX `labels_name_uq`;--> statement-breakpoint
ALTER TABLE `labels` ADD `owner_id` text REFERENCES principals(id);--> statement-breakpoint
-- Labels made while everyone shared one palette go to the superadmin. They stay
-- on every card that already carries them, whoever made it.
UPDATE `labels` SET `owner_id` = (SELECT `id` FROM `principals` WHERE `role` = 'super' LIMIT 1);--> statement-breakpoint
CREATE UNIQUE INDEX `labels_owner_name_uq` ON `labels` (`owner_id`,`name`);