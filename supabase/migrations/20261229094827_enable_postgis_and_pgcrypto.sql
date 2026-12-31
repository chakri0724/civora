-- Keep extensions out of the API-exposed public schema.
create schema if not exists extensions;

create extension if not exists postgis with schema extensions;
create extension if not exists pgcrypto with schema extensions;
