create table if not exists capacitance_comment_moderation (
 user_id varchar(128) primary key,
 author_name varchar(255) not null,
 warnings smallint not null default 0 check(warnings between 0 and 3),
 blocked boolean not null default false,
 last_post_at timestamptz,
 updated_at timestamptz not null default now()
);
create table if not exists capacitance_comment_attempts (
 user_id varchar(128) not null references capacitance_comment_moderation(user_id) on delete cascade,
 request_id uuid not null,
 content_hash varchar(64) not null,
 rejected boolean not null,
 processed boolean not null default false,
 created_at timestamptz not null default now(),
 primary key(user_id,request_id)
);
create table if not exists capacitance_comments (
 id uuid primary key,
 user_id varchar(128) not null references capacitance_comment_moderation(user_id) on delete cascade,
 author_name varchar(255) not null,
 content text not null check(char_length(content) between 2 and 1500),
 created_at timestamptz not null default now(),
 unique(user_id,id)
);
create index if not exists capacitance_comments_recent on capacitance_comments(created_at desc,id desc);
