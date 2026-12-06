-- Runs once, only when the PostgreSQL data volume is first created.
-- The main database (payflow) is created by POSTGRES_DB in docker-compose.yml.
CREATE DATABASE payflow_test;
