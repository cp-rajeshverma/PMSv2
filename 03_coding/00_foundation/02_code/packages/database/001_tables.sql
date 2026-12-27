-- First answers to requests with a request key (S03-5). A row is saved in the same transaction as the change it is about.
-- It counts for 24 hours. The answer can hold personal data, so it is removed after that.
CREATE TABLE foundation_request (
  id            INTEGER PRIMARY KEY,
  person_id     INTEGER NOT NULL,                              -- who sent it. A key belongs to one person
  request_key   TEXT NOT NULL CHECK (request_key <> ''),
  route         TEXT NOT NULL,                                 -- the operation in the contract
  content_hash  TEXT NOT NULL CHECK (length(content_hash) = 64),
  status        INTEGER NOT NULL CHECK (status BETWEEN 200 AND 299),
  answer        TEXT NOT NULL CHECK (json_valid(answer)),
  created_at    TEXT NOT NULL,
  UNIQUE (person_id, request_key)
) STRICT;
CREATE INDEX foundation_request_created ON foundation_request (created_at);
