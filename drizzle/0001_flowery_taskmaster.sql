CREATE TABLE `articleCache` (
	`id` int AUTO_INCREMENT NOT NULL,
	`source` varchar(100) NOT NULL,
	`title` text NOT NULL,
	`link` varchar(500) NOT NULL,
	`summary` text,
	`content` text,
	`publishedAt` timestamp,
	`cachedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `articleCache_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `favorites` (
	`id` int AUTO_INCREMENT NOT NULL,
	`telegramUserId` varchar(64) NOT NULL,
	`articleTitle` text NOT NULL,
	`articleLink` varchar(500) NOT NULL,
	`articleSource` varchar(100) NOT NULL,
	`articleSummary` text,
	`savedAt` timestamp NOT NULL DEFAULT (now()),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `favorites_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `searchHistory` (
	`id` int AUTO_INCREMENT NOT NULL,
	`telegramUserId` varchar(64) NOT NULL,
	`query` varchar(255) NOT NULL,
	`resultsCount` int DEFAULT 0,
	`searchedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `searchHistory_id` PRIMARY KEY(`id`)
);
