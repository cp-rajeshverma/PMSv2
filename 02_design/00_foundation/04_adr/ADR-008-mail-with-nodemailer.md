# ADR-008: Send email with Nodemailer

- **Status:** Accepted, 26 December 2026
- **Decides:** how SIA and RAM hand an email to the mail server
- **Owner:** Rajesh Verma

## Situation

Invitations and links for a new password are sent by email (RULE-ACC-12, RULE-ACC-17). The mail server is set at installation. Node.js has no part that talks to a mail server, and a new package needs a decision (S01-6).

## Options

| | Nodemailer 11.4.0 | Own code | The interface of one mail provider |
|---|---|---|---|
| Works with any mail server | Yes | Yes | No |
| Encryption, sign-in, special characters | Built in | To be written and maintained | Built in |
| Packages to maintain | One, without further packages | None | One for each provider |
| Licence | MIT-0 | – | Differs |

## Decision

Use Nodemailer. Only the mail part of the foundation imports it.

## Why

It is one package without dependencies, and a customer with a dedicated installation can use their own mail server. Talking to mail servers correctly is not something to write again.

## Consequences

- Settings: address, port, name and password of the mail server, and the sender. Without an address, sending is off and an admin copies the link.
- The connection must be encrypted. The server refuses to start with a setting that sends the password in the open.
- An email is a job with three attempts (AD-10) and a time limit of 10 seconds for each.
- "Sent" means that the mail server accepted it. Whether it arrived is not known.
- Version and licence were read from the package register on 26 December 2026. Sending was not tried, because there is no mail server yet. It is tried in step 3 of `04_user-access`.
