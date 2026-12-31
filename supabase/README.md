# Supabase

This directory holds the local configuration for your Supabase project, along with the migrations, functions, and seed data you add over time. Commit it to version control, but leave out local CLI state such as `.temp/` and any file with secrets, like `functions/.env`.

Run `supabase --help` to see what the CLI can do, or read the [local development guide](https://supabase.com/docs/guides/local-development).

[Supabase](https://supabase.com) is an open source Postgres development platform.

## Local sample data

`seed.sql` adds a fictional area and authority hierarchy plus sample users, roles, issues, photo metadata, votes, a moderation flag, an escalation, an official update, and published/draft campaigns. It is configured to run during `supabase db reset` and can also be applied to a running local database with `supabase db query --file supabase/seed.sql`.

The `civora-issue-quarantine` Storage bucket is private, accepts JPEG/PNG/WebP files up to 20 MiB, and is provisioned by a migration. Storage object access remains denied until the signed upload and sanitization pipeline is implemented.

The local sample accounts use phone OTP `123456`:

- Resident one: `+12025550101`
- Resident two: `+12025550102`
- Ward officer: `+12025550103`
- NGO partner: `+12025550104`
- Administrator: `+12025550105`

All names, areas, issues, and account numbers are development fixtures. The sample photo row contains metadata only; it does not create an image object in Storage.
