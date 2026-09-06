import { register } from 'node:module'
import { pathToFileURL } from 'node:url'
import { resolve as resolvePath } from 'node:path'
register(pathToFileURL(resolvePath(import.meta.dirname, 'alias-loader-probe.mjs')))
P
node --import file:///R:/frontAndBehind/.temp/alias-register-probe.mjs run-match.mjs 2>&1 | grep -E "probe.*TmdbMetaService|probe.*titleMatcher" | head -4
__zcode_status=$?
if [ "$__zcode_status" -eq 0 ]; then pwd -P > '/c/Users/icestone/AppData/Local/Temp/zcode-5423f963-95bc-4ff3-b6e9-975ba99df470-cwd'; fi
exit "$__zcode_status"
