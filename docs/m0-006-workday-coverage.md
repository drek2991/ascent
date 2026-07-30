# M0-006 Workday Coverage Ledger

This ledger tracks structural coverage for the approved M0-006 current-view model. It records no answer values, file names, paths, credentials, account identifiers, cookies, tokens, or authenticated page content. Automated fixture status describes synthetic, value-free tests. Physical-Mac checks must run against the exact implementation commit before closeout; they are truthfully marked **not run** here.

## View coverage

| Approved view | Expected sections and questions | Composites and required evidence | Custom controls and files | Repeatables and action links | Answer policies | Automated fixture status | Physical-Mac status | Unsupported structures / residual limitations |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Create Account | Account questions; hidden non-human control excluded | Required native/ARIA/group evidence | Native text and password | Account actions observed only | Contact deterministic; password manual-only | Covered by model, policy, planner, visibility, and renderer tests | Not run | Exact live question count and marker mapping require authenticated validation |
| My Information | Named semantic sections and ungrouped fallback | Required/optional/unspecified evidence | Native and Workday select proxies | Section ownership only | Name/contact/address deterministic | Covered by generic section, Workday marker, policy, and renderer tests | Not run | Heading-owned live structure may conservatively remain ungrouped |
| Work Experience | Experience section and record questions | Month/year and month/day/year composite parts | Native/custom choices | Collection, records, Add Another, Remove links | Employment deterministic | Covered by composite, repeatable, Workday, model, and renderer tests | Not run | Record detection requires explicit owner plus repeat/add evidence |
| Education | Education section and record questions | Completion date/year parts | Degree proxy | Collection and record ownership | Education deterministic | Covered by Workday proxy, semantic-part, repeatable, policy tests | Not run | Exact live completion-year semantics require authenticated validation |
| Languages | Language section and proficiency questions | Requirement state from associated evidence only | Language/proficiency proxies | Collection, Add Another, record ownership | Language deterministic | Covered by Workday proxy, repeatable, policy tests | Not run | Checkbox-like cardinality stays unknown without exact single-select evidence |
| Resume/CV | Upload question and static instructions | Requirement evidence on upload owner | Structural accept/multiple/existing-file facts only | Remove/replace metadata only | Unsupported secure upload manual-only | Covered by file model, policy, planner, and renderer tests | Not run | No file name, path, File object, content, or upload execution is read |
| Application Questions | Screening questions | Required/optional/unspecified evidence | Native/custom choices | Actions observed only | Authorization, sponsorship, government/company employment, employee status, citizenship, non-compete confirmed-fact-only | Covered by requirement, policy, choice, planner tests | Not run | Ambiguous company questions remain unclassified |
| Voluntary Disclosures | Disclosure section and question groups | Group requirement evidence | Choice groups with conservative cardinality | Actions observed only | Demographic, veteran, relationship explicit-answer-only | Covered by policy, grouping, renderer tests | Not run | No demographic answer is inferred or persisted |
| Terms and Conditions | Legal wording and acceptance controls | Long wording preserved to approved limits | Standalone checkbox or choice group | Review actions observed only | Explicit answer when the prompt requires it; otherwise unclassified | Covered by 4,096/1,024 wording, checkbox, renderer tests | Not run | Overflow is visibly incomplete and review-required |
| Self Identify | Self-identification section | Composite date and group evidence | Mutually exclusive group only when exact semantics establish it | Actions observed only | Disability explicit-answer-only | Covered by policy, composite, cardinality, renderer tests | Not run | Checkbox markup alone does not establish single choice |
| Final Review / pre-submit | Consolidated review structure; zero controls allowed | No completeness inference | No draft controls required | Dangerous Submit is metadata-only | No review values enter policy or identity | Covered by purpose, zero-control planner, identity, renderer tests | Not run | M0-006 does not extract/reconcile the review dataset |
| Confirmation | Post-completion structure with no Submit/data-entry controls | Not applicable | No answer controls expected | Completion metadata only | Not applicable | Covered by strict page-purpose contract and identity rules | Not run | Exact Workday confirmation marker requires authenticated validation |

## Final Review value-free category benchmark

Every visible final Review category must receive one outcome during the physical-Mac walkthrough. Values are prohibited from this ledger.

| Field category | Required outcome before acceptance | Initial automated status | Physical-Mac outcome |
| --- | --- | --- | --- |
| Name and contact | Represented, system-owned/derived, explicitly excluded with rationale, or acceptance-blocking defect | Model/policy fixtures cover structural representation | Not run |
| Address | One of the four required outcomes | Model/policy fixtures cover structural representation | Not run |
| Work experience | One of the four required outcomes | Repeatable/composite fixtures cover structural representation | Not run |
| Education | One of the four required outcomes | Repeatable/custom-control fixtures cover structural representation | Not run |
| Languages | One of the four required outcomes | Repeatable/custom-control fixtures cover structural representation | Not run |
| Resume/CV | One of the four required outcomes | File structure is represented; content is explicitly excluded | Not run |
| Application screening | One of the four required outcomes | Confirmed-fact policy fixtures cover categories | Not run |
| Voluntary disclosures | One of the four required outcomes | Explicit-answer policy fixtures cover categories | Not run |
| Terms and conditions | One of the four required outcomes | Long wording and choice fixtures cover structure | Not run |
| Self identify | One of the four required outcomes | Explicit-answer/composite fixtures cover structure | Not run |
| ATS/system-derived summaries | One of the four required outcomes | Deliberately excluded from identity when user-generated or value-bearing | Not run |
| Submit boundary | Represented as dangerous metadata-only | Automated purpose/planner/renderer coverage | Not run |

## Closeout requirements

The physical-Mac walkthrough and final Review inventory are not available in this Linux implementation environment. Until they are completed, M0-006 remains implementation-complete but acceptance-incomplete. The closeout child commit must:

1. change this ledger and directly related checklist documentation only;
2. replace every **Not run** cell with a sanitized pass/fail outcome and assign every Review category one of the four required outcomes;
3. prove executable source is byte-identical to the physically tested implementation commit;
4. rerun formatting/documentation checks, build, tests, audit, and `git diff --check`;
5. launch once on Mac and confirm Build diagnostics show the closeout commit hash and application model/fill-plan versions 2/2.
