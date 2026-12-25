# Changelog

## [1.2.1](https://github.com/AraneaDev/kanon/compare/v1.2.0...v1.2.1) (2026-12-25)


### Fixes

* keep the last two sections of the report in their columns ([#87](https://github.com/AraneaDev/kanon/issues/87)) ([81d6937](https://github.com/AraneaDev/kanon/commit/81d693768803498a15d1d3ba6c2efe3c6e3c0402))

## [1.2.0](https://github.com/AraneaDev/kanon/compare/v1.1.0...v1.2.0) (2026-12-24)


### Features

* draw the pane and the start card in the AraneaDev house style ([#85](https://github.com/AraneaDev/kanon/issues/85)) ([ae0034a](https://github.com/AraneaDev/kanon/commit/ae0034adb28c1c2c077766f4762f0a266bfb35aa))


### Fixes

* load again on Claude Code versions that keep modules apart ([ae0034a](https://github.com/AraneaDev/kanon/commit/ae0034adb28c1c2c077766f4762f0a266bfb35aa))

## [1.1.0](https://github.com/AraneaDev/kanon/compare/v1.0.0...v1.1.0) (2026-12-24)


### Features

* draw the start message as a card ([c6c4846](https://github.com/AraneaDev/kanon/commit/c6c4846a0bb9117b9b8d5d7cb7c7654ff10c9630))
* show a short start message instead of Claude's brief ([d287b79](https://github.com/AraneaDev/kanon/commit/d287b7909c41360b96a4b084f25d94af48cca6f5))


### Fixes

* expect AGENTS.md only where Claude Code loads it ([32ead94](https://github.com/AraneaDev/kanon/commit/32ead943e7c9a18a7d9c7730e7a3f83bcb00eed9))
* honour managed excludes, managed text and a custom memory folder ([20a3893](https://github.com/AraneaDev/kanon/commit/20a38930d204dc3e0169833611538a50f8a61336))
* keep a session's findings when a subagent, a late claim or an import gets in the way ([b0ce7a2](https://github.com/AraneaDev/kanon/commit/b0ce7a21bbe309c88019fee09d94f155f76bbba9))
* keep a subagent compaction from cutting off the session's report ([49f97d7](https://github.com/AraneaDev/kanon/commit/49f97d7c9e19a4512713fca650e7b9f3082e11d7))
* report files only a subagent loaded in their own section ([ed3c48e](https://github.com/AraneaDev/kanon/commit/ed3c48ee40fd5534385ef8d159d25f1c4a12dcba))
* stop calling a parent folder's own CLAUDE.md foreign ([5de4a4e](https://github.com/AraneaDev/kanon/commit/5de4a4e473160a8cfbfbbe4c5fa93ca583fd15ca))

## [1.0.0](https://github.com/AraneaDev/kanon/compare/v0.0.28...v1.0.0) (2026-12-15)


### Features

* promote Kanon to its first stable release ([#81](https://github.com/AraneaDev/kanon/issues/81)) ([34caa34](https://github.com/AraneaDev/kanon/commit/34caa34d38f6b4c62905426b146911c13cb60911))

## [0.0.28](https://github.com/AraneaDev/kanon/compare/v0.0.27...v0.0.28) (2026-12-11)


### Fixes

* run the SessionEnd report detached so shutdown cannot cancel it ([#72](https://github.com/AraneaDev/kanon/issues/72)) ([9ac43d3](https://github.com/AraneaDev/kanon/commit/9ac43d34aca14c826ab8b6a83b353be0f6b12f26))

## [0.0.27](https://github.com/AraneaDev/kanon/compare/v0.0.26...v0.0.27) (2026-10-30)


### Fixes

* **pane:** open the pane transparent, as the Knossos pane does ([#68](https://github.com/AraneaDev/kanon/issues/68)) ([83c8fcf](https://github.com/AraneaDev/kanon/commit/83c8fcf0b105b7673381d0d3007f84e1186f902c))

## [0.0.26](https://github.com/AraneaDev/kanon/compare/v0.0.25...v0.0.26) (2026-10-24)


### Fixes

* let a long card scroll, opened from its n more row ([#66](https://github.com/AraneaDev/kanon/issues/66)) ([2f00e2b](https://github.com/AraneaDev/kanon/commit/2f00e2bcdf383393474fb9635c4731c5ee4fb935))

## [0.0.25](https://github.com/AraneaDev/kanon/compare/v0.0.24...v0.0.25) (2026-10-24)


### Features

* show every hook, skill and agent memory, by scope ([#63](https://github.com/AraneaDev/kanon/issues/63)) ([05b61d5](https://github.com/AraneaDev/kanon/commit/05b61d55005f422bcb7d609651f3920b1060413d))


### Fixes

* stop calling an example home directory gone ([#62](https://github.com/AraneaDev/kanon/issues/62)) ([c7e1ae9](https://github.com/AraneaDev/kanon/commit/c7e1ae917f98acde92a00dc0b5f828a3cae0d377))

## [0.0.24](https://github.com/AraneaDev/kanon/compare/v0.0.23...v0.0.24) (2026-10-24)


### Fixes

* show an item's text in its detail, not behind v ([#59](https://github.com/AraneaDev/kanon/issues/59)) ([87a64df](https://github.com/AraneaDev/kanon/commit/87a64dfc0d80b3349107a9eea4d9afeb9172249c))

## [0.0.23](https://github.com/AraneaDev/kanon/compare/v0.0.22...v0.0.23) (2026-10-24)


### Fixes

* make the pane's keys work and read right ([#57](https://github.com/AraneaDev/kanon/issues/57)) ([0b80c90](https://github.com/AraneaDev/kanon/commit/0b80c90336d08f5146dbbd603776efcf5719e1fc))

## [0.0.22](https://github.com/AraneaDev/kanon/compare/v0.0.21...v0.0.22) (2026-10-24)


### Fixes

* make the Kanon pane usable after its first live run ([#55](https://github.com/AraneaDev/kanon/issues/55)) ([6f3786e](https://github.com/AraneaDev/kanon/commit/6f3786ebc63f9005c991c859b0d4583214505aff))

## [0.0.21](https://github.com/AraneaDev/kanon/compare/v0.0.20...v0.0.21) (2026-10-24)


### Features

* a Kanon pane beside the chat, opened with /kanon ([#54](https://github.com/AraneaDev/kanon/issues/54)) ([4f7b57f](https://github.com/AraneaDev/kanon/commit/4f7b57f0dc7879ad354954dab5f59b91cc142eb4))
* see everything that steers a session and flag what is stale ([#53](https://github.com/AraneaDev/kanon/issues/53)) ([34853ae](https://github.com/AraneaDev/kanon/commit/34853ae8fad33f4688bb13b6fe6e4ed7058c5b01))


### Fixes

* correct ConfigChange fields, NUL-damaged logs, brief size and oversized files ([#51](https://github.com/AraneaDev/kanon/issues/51)) ([610f212](https://github.com/AraneaDev/kanon/commit/610f212e7e7bafcaefbd78d4bb9488f02cce41fc))


### Refactoring

* give each CLI command its own function ([#48](https://github.com/AraneaDev/kanon/issues/48)) ([81a5d06](https://github.com/AraneaDev/kanon/commit/81a5d0653a9a0f57c1df452c9112ce59582e5561))

## [0.0.20](https://github.com/AraneaDev/kanon/compare/v0.0.19...v0.0.20) (2026-09-16)


### Fixes

* handle non-repository roots ([#43](https://github.com/AraneaDev/kanon/issues/43)) ([529e658](https://github.com/AraneaDev/kanon/commit/529e65834ae38b696cf59d4e0324827a2283f045))
* ignore release configuration changes ([#45](https://github.com/AraneaDev/kanon/issues/45)) ([3d735a4](https://github.com/AraneaDev/kanon/commit/3d735a4a9c5a86b090b46247211220875ba88d76))

## [0.0.19](https://github.com/AraneaDev/kanon/compare/v0.0.18...v0.0.19) (2026-09-16)


### Continuous integration

* **release:** allow Release Please to be run by hand ([#41](https://github.com/AraneaDev/kanon/issues/41)) ([0830fb8](https://github.com/AraneaDev/kanon/commit/0830fb82c88f6397b074d9782207072296340c71))

## [0.0.18](https://github.com/AraneaDev/kanon/compare/v0.0.17...v0.0.18) (2026-09-16)


### Continuous integration

* **pr-title:** check out the base branch, not the pull request's pinned base commit ([#39](https://github.com/AraneaDev/kanon/issues/39)) ([6a5857e](https://github.com/AraneaDev/kanon/commit/6a5857ec4d37f4b79124f1dc4fbba51166fb597e))

## [0.0.17](https://github.com/AraneaDev/kanon/compare/v0.0.16...v0.0.17) (2026-09-16)


### Continuous integration

* **pr-title:** share one commit-style rule between CI and the hook ([#37](https://github.com/AraneaDev/kanon/issues/37)) ([00b3207](https://github.com/AraneaDev/kanon/commit/00b32078e83115071c74696d3c391f7444d4a122))

## [0.0.16](https://github.com/AraneaDev/kanon/compare/v0.0.15...v0.0.16) (2026-09-15)


### Continuous integration

* **pr-title:** refuse a pull request title that is not a Conventional Commit ([#35](https://github.com/AraneaDev/kanon/issues/35)) ([660c755](https://github.com/AraneaDev/kanon/commit/660c755f66a78293e415d11a14c3d044aae64365))

## [0.0.15](https://github.com/AraneaDev/kanon/compare/v0.0.14...v0.0.15) (2026-09-15)


### Documentation

* **readme:** credit the author and link the write-up ([#33](https://github.com/AraneaDev/kanon/issues/33)) ([f8535e8](https://github.com/AraneaDev/kanon/commit/f8535e83f37180bbf58267f217b045410d0b9d44))

## [0.0.14](https://github.com/AraneaDev/kanon/compare/v0.0.13...v0.0.14) (2026-09-08)


### Continuous integration

* scope the concurrency group to the pull request, not the base branch ([#31](https://github.com/AraneaDev/kanon/issues/31)) ([6dbf579](https://github.com/AraneaDev/kanon/commit/6dbf579c60b3cf96a5d127e39f78a62093fdafca))

## [0.0.13](https://github.com/AraneaDev/kanon/compare/v0.0.12...v0.0.13) (2026-09-08)


### Continuous integration

* cancel superseded runs and give every job a timeout ([#29](https://github.com/AraneaDev/kanon/issues/29)) ([dbc529e](https://github.com/AraneaDev/kanon/commit/dbc529e409e8fe20b1995249274c2a078f30ccc0))

## [0.0.12](https://github.com/AraneaDev/kanon/compare/v0.0.11...v0.0.12) (2026-09-07)


### Refactoring

* resolve paths through the shared helper in classify too ([#27](https://github.com/AraneaDev/kanon/issues/27)) ([b10d68c](https://github.com/AraneaDev/kanon/commit/b10d68c2109dbb1fd9a9a235436c0d55e007af9d))

## [0.0.11](https://github.com/AraneaDev/kanon/compare/v0.0.10...v0.0.11) (2026-09-07)


### Features

* add whose and audit, two answers about where a directive came from ([#26](https://github.com/AraneaDev/kanon/issues/26)) ([56eebde](https://github.com/AraneaDev/kanon/commit/56eebdec39d9fecebfc9b6677ee3f4b6908bd729))
* report instruction-set drift, and foreign files that load mid-session ([#23](https://github.com/AraneaDev/kanon/issues/23)) ([8bac164](https://github.com/AraneaDev/kanon/commit/8bac16412ba89739a621eb57bf722065003c0039))


### Fixes

* report the right instruction files in a worktree and a resumed session ([#24](https://github.com/AraneaDev/kanon/issues/24)) ([85a4276](https://github.com/AraneaDev/kanon/commit/85a42763bd513d09c796565891ca9fd79d6a4b56))

## [0.0.10](https://github.com/AraneaDev/kanon/compare/v0.0.9...v0.0.10) (2026-09-01)


### Documentation

* stop showing the brief twice, and correct the colour table ([#21](https://github.com/AraneaDev/kanon/issues/21)) ([ce81f5e](https://github.com/AraneaDev/kanon/commit/ce81f5e46e81d66de348449d1fde47bb824e2cda))

## [0.0.9](https://github.com/AraneaDev/kanon/compare/v0.0.8...v0.0.9) (2026-09-01)


### Features

* run the kanon command without a bash tool call ([#19](https://github.com/AraneaDev/kanon/issues/19)) ([36aa83a](https://github.com/AraneaDev/kanon/commit/36aa83a409c60c264e932378a2561124bd30044c))

## [0.0.8](https://github.com/AraneaDev/kanon/compare/v0.0.7...v0.0.8) (2026-09-01)


### Documentation

* link the project site from the readme ([#18](https://github.com/AraneaDev/kanon/issues/18)) ([91bc3dd](https://github.com/AraneaDev/kanon/commit/91bc3dd18fa9c89891ddfe30e58a31d6052ff40f))
* point the badge at the renamed /tools section ([#16](https://github.com/AraneaDev/kanon/issues/16)) ([ec691e7](https://github.com/AraneaDev/kanon/commit/ec691e7d142d99f11093d636304d1071bceb876d))

## [0.0.7](https://github.com/AraneaDev/kanon/compare/v0.0.6...v0.0.7) (2026-08-30)


### Documentation

* name the SSH clone failure in the install section ([#14](https://github.com/AraneaDev/kanon/issues/14)) ([56278c2](https://github.com/AraneaDev/kanon/commit/56278c288071703a7f19398027cec485eb4b7628))

## [0.0.6](https://github.com/AraneaDev/kanon/compare/v0.0.5...v0.0.6) (2026-08-28)


### Continuous integration

* move off the actions still running on Node 20 ([df0d7fa](https://github.com/AraneaDev/kanon/commit/df0d7fa2ea621cfc85218ac36c581fb6040a31c6))

## [0.0.5](https://github.com/AraneaDev/kanon/compare/v0.0.4...v0.0.5) (2026-08-28)


### Documentation

* correct what the session-start brief says on a resumed session ([13d0b43](https://github.com/AraneaDev/kanon/commit/13d0b4347ada81800a5ac4afb86173062905c224))

## [0.0.4](https://github.com/AraneaDev/kanon/compare/v0.0.3...v0.0.4) (2026-08-28)


### Documentation

* point at the site's marketplace ([6e17b5d](https://github.com/AraneaDev/kanon/commit/6e17b5d27d631c6f4d962c06ed6225b328668172))


### Continuous integration

* assert the marketplace Kanon actually ships from ([27c4b3d](https://github.com/AraneaDev/kanon/commit/27c4b3d1e35e6cf38758c74013812e0108afda25))

## [0.0.3](https://github.com/AraneaDev/kanon/compare/v0.0.2...v0.0.3) (2026-08-27)


### Documentation

* link the README to the project page ([043ccd8](https://github.com/AraneaDev/kanon/commit/043ccd8c0a2d96d70d91b1ff43dee497a470b1a1))

## [0.0.2](https://github.com/AraneaDev/kanon/compare/v0.0.1...v0.0.2) (2026-08-27)


### Features

* brief Claude at session start, and colour the report for a terminal ([3311b54](https://github.com/AraneaDev/kanon/commit/3311b5404800ff34ed48c004d30146e4c55d80fd))


### Fixes

* never let an unset CLAUDE_PLUGIN_ROOT fail a session ([e8d4ce2](https://github.com/AraneaDev/kanon/commit/e8d4ce2c6650ec2ceffa308610099a95ec766c50))


### Documentation

* show the report, the brief and the self-doubt sections as screenshots ([29b1ba1](https://github.com/AraneaDev/kanon/commit/29b1ba12b2ed8428e7fbd21ccac943110c35a4e0))


### Tests

* cover the failure branches discovery and pruning never reached ([b5a55a8](https://github.com/AraneaDev/kanon/commit/b5a55a899120d735a5024f92b34d714e94f04228))

## 0.0.1 (2026-08-27)


### Features

* add marketplace manifest so the plugin can be installed ([2d0dc0f](https://github.com/AraneaDev/kanon/commit/2d0dc0f0590d076fe33ac6a58272e0370d237559))
* assemble the candidate set and apply claudemdexcludes ([e029660](https://github.com/AraneaDev/kanon/commit/e029660a5ce5abf809c630fc5ba234dece27dc32))
* classify a loaded instruction file by where it came from ([8d1c41d](https://github.com/AraneaDev/kanon/commit/8d1c41d426307c62ced6f4ba13a7c25dccefe8e3))
* discover rules directories recursively and label path-scoped rules ([6afc640](https://github.com/AraneaDev/kanon/commit/6afc64067792266ce5abd4f2c983163dd5e4866d))
* enumerate instruction candidates from the ancestor walk and fixed scopes ([75590ad](https://github.com/AraneaDev/kanon/commit/75590ad05b8dd7497f8234ed7cac1c849883841d))
* follow claude.md imports to depth four, skipping code blocks ([768c235](https://github.com/AraneaDev/kanon/commit/768c235c3bb168b7abc32b026e8e1db70077b844))
* join recorded loads against candidates and flag model disagreement ([b97bd46](https://github.com/AraneaDev/kanon/commit/b97bd46f02935be709d383f3eaf98c5040dffc40))
* record instruction-load payloads from the hot hook path ([2bb21bb](https://github.com/AraneaDev/kanon/commit/2bb21bb9008a334f8383e076bc9927228519ef06))
* render the session report ([1c253b3](https://github.com/AraneaDev/kanon/commit/1c253b322252573bf0e48a32cfdb0a4a1efdde61))
* report on demand, warn on a foreign load, and write at session end ([1b03bc3](https://github.com/AraneaDev/kanon/commit/1b03bc37031f8e2892362665961eb45ffccf73ab))
* skip oversized instruction files and prune old records ([545ee22](https://github.com/AraneaDev/kanon/commit/545ee228e5b5fce859d31ccaa8be6c8996fa3844))


### Fixes

* emit valid JSON for non-JSON payloads with escaped unparsed field ([3953f86](https://github.com/AraneaDev/kanon/commit/3953f86a7c505f5933c8c095845f9490b998a52e))
* guarantee column separation in the rendered report ([358662d](https://github.com/AraneaDev/kanon/commit/358662d7da55090b19ceb1d23946dc593f512f18))
* handle utf-8 bom in path-scoped detection and strengthen symlink cycle test ([b540518](https://github.com/AraneaDev/kanon/commit/b540518099a08afe4ed178e252d837a34d72bca6))
* keep model-disagreeing loads in the loaded report, not just modelDisagrees ([97940c4](https://github.com/AraneaDev/kanon/commit/97940c4ae7a48ae8e948532155c57b869ddf5d1a))
* match session roots through realpath and stop tests touching the real home ([6e95158](https://github.com/AraneaDev/kanon/commit/6e951589c4cdee83e3c26a7724e802107c96da32))
* note oversized, unreadable and missing-target files instead of skipping them silently ([35e910d](https://github.com/AraneaDev/kanon/commit/35e910da547354241e6b469f40ce795423575669))
* resolve session roots through symlinks so project files are not called foreign ([4604449](https://github.com/AraneaDev/kanon/commit/4604449901e00684ef3055002d0431b1d6872fd8))
* root the subdirectory walk at cwd and exclude imports seeded by excluded files ([83bf6dc](https://github.com/AraneaDev/kanon/commit/83bf6dc7ec802161ca95946dcee4129872295abb))
* scope the session fallback to the repository it was recorded in ([ae544ce](https://github.com/AraneaDev/kanon/commit/ae544ce51808ef8e95493733b63ccf82331e0717))
* seed files excluded from map, depth boundary tests, regex punctuation, unterminated fences, tilde expansion test ([07abf55](https://github.com/AraneaDev/kanon/commit/07abf5540991099af81d20ed6c80238f090f73e1))
* wire the real import map into reports and quiet false model alarms ([205c9bf](https://github.com/AraneaDev/kanon/commit/205c9bfa5cfd4ed0967f9ca5834ed6f14209d358))


### Documentation

* describe the kanon marketplace rather than reusing the hub blurb ([27eac50](https://github.com/AraneaDev/kanon/commit/27eac5001939ef20798f4ab0175520ada8d095a2))
* design kanon, an instruction-load ledger with origin classification ([99eb299](https://github.com/AraneaDev/kanon/commit/99eb299e00df29421b3ce682119ba460b6908a3d))
* implementation plan for kanon ([22e0a9b](https://github.com/AraneaDev/kanon/commit/22e0a9b297b1a67263d785c8353ddcc9de6942e9))
* rewrite the readme in the house format and add the licence file ([e3c1342](https://github.com/AraneaDev/kanon/commit/e3c1342ce80a4e632b3288b90e412691079ce5b7))


### Tests

* add order and deduplication coverage for walkCandidates ([2e4300b](https://github.com/AraneaDev/kanon/commit/2e4300b67d17bc0f98068448f1b0eb58199e3bd4))
* resolve temp fixtures through realpath so macos compares like with like ([e4140a0](https://github.com/AraneaDev/kanon/commit/e4140a036ad5cf1f8b06665f0413567a800ea347))


### Continuous integration

* add the test, lint, manifest and docs workflows plus release-please ([ca53992](https://github.com/AraneaDev/kanon/commit/ca5399292b4c83be94bf66704f00ff17186016ee))
