# Extending the generated code: custom code, section 10: Packages

One section page of `custom-code.md`. The card [`../custom-code.md`](../custom-code.md) holds
the central rules and one line per rule (ids `GCC10.<k>` for this page); this page holds the
full text. Read it when a step or a rule of the card sends you here, once per run. "Section N"
in the text names the other pages of this folder (`NN-*.md`); a link `../<page>.md` is a genesis
page next to the card.

## Packages

Third-party dependencies are `serviceSettings.serviceBasics.packages[]` entries: `manager`,
`name`, `version` (`"*"` is latest), optional `importAs`, optional `options`.

| `manager` | Written into |
|---|---|
| `npm` | `package.json` dependencies |
| `pip` | `pyproject.toml` |
| `maven` (`name` is `groupId:artifactId`) | `pom.xml` |
| `nuget` | `.csproj` |
| `gomod` (`name` is the module path) | `go.mod` |
| `cargo` | `Cargo.toml` (`options` carry crate features) |
| `composer` | nowhere (no service language generates it) |
| `vcpkg`, `conan`, `apt` | the build image, for native libraries a kernel links |

Each target takes only the entries whose manager matches its language. An npm package used only by
a `ts` body is not loaded by a non-nodejs service: declare the target language's equivalent and use
it from the native body. `importAs` also binds the package into MScript, so an expression can say
`dayjs(this.createdAt)`; without it the package is only installed and the function imports it itself.
The nodejs compiler also merges `import` and `require` references in your library modules into
`package.json`. Older `nodejsPackages[]` items are migrated into `packages[]` (`defaultImportConst`
becomes `importAs`). For `apt`, `name` matches `^[a-z0-9][a-z0-9+.-]+$` and `version` is `"*"` or
matches `^[0-9][A-Za-z0-9.+:~-]*$`.

A native C or C++ library is a `NativeKernel` on `library.nativeKernels[]`, called as
`LIB.<name>(...)` and linked into the service binary through FFI. Use it only when a specific
native library must be linked: it adds a native build dependency, a crash takes the process down, and it
has no database or session access. Keep calls coarse. Its design is in the kernel pattern of mind-set.
