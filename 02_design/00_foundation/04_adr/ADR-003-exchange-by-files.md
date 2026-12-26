# ADR-003: SIA and RAM exchange numbered files

- **Status:** Accepted, 26 December 2026
- **Decides:** how published records reach RAM, and decisions reach SIA
- **Owner:** Rajesh Verma

## Situation

SIA and RAM are separate. Each must work when the other is stopped. A failed publish must never leave RAM with a mix of old and new.

## Options

| | Numbered files in a shared folder | RAM asks SIA over the network | SIA sends to RAM over the network |
|---|---|---|---|
| Other side stopped | No effect | RAM gets nothing new | Publishing fails or needs a queue |
| Half a publish | Not possible | Needs care | Needs care |
| Access between servers | A folder both can reach | Address, key and certificate | Address, key and certificate |
| Speed | Seconds | At once | At once |

## Decision

An exchange folder with two halves. SIA writes to `from-sia`, RAM writes to `from-ram`. Each publish is one complete file with the next number, written under a temporary name and then renamed. The reader looks every 10 seconds and takes the highest number.

## Why

It is the simplest way that keeps both sides independent. In a trial, one process published 104 files while another read 3,285 times. No read was incomplete, and none went back to an earlier file.

## Consequences

- RAM shows a publish after a few seconds, not at once.
- Files are kept. The last 20 for each project stay, older ones are removed by the side that wrote them.
- Only the two server accounts may open the folder, because it holds project documents.
- If the servers cannot share a folder, for example in different networks, the same files can be sent over HTTPS. The format stays.
- The trial used one computer. A folder shared over a network has to be tried before it is used.
