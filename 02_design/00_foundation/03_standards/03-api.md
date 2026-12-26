# Standard 03: API and exchange

**Read this when** adding or changing an API or an exchanged file. **Builds on:** AD-3, AD-6, AD-7, AD-9 ([architecture](../01_architecture/architecture.md)). These are not repeated here.

| Id | Rule | Checked by |
|---|---|---|
| S03-1 | The contract is written and approved first: OpenAPI 3.1 for an API, JSON Schema for an exchanged file | Review |
| S03-2 | The server checks input against the same schema that is in the contract. Unknown fields are refused | Test |
| S03-3 | Addresses name things in the plural; an action that is not a plain change is a last word: `POST /api/v1/projects/SIARAM/runs/RUN-003/publish` | Review |
| S03-4 | `GET` changes nothing. A repeated `PUT` or `DELETE` gives the same result | Test |
| S03-5 | Starting something twice by accident is prevented: a `POST` that creates carries a request key, and the server answers a repeat with the first result | Test |
| S03-6 | Every change to an existing item sends the version the browser saw | Test |
| S03-7 | Lists have a limit, 100 by default and 500 at most, and say if there is more | Test |
| S03-8 | An item a person may not see answers 404, the same as an item that does not exist | Test |
| S03-9 | A reader of an exchanged file ignores fields it does not know and refuses a format number it does not know | Test |
| S03-10 | An example of every answer and every exchanged file is stored with the contract and used in tests | Test |
