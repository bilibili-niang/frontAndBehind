import { register } from 'node:module'
import { pathToFileURL } from 'node:url'
import { resolve as resolvePath } from 'node:path'
const loaderPath = resolvePath(import.meta.dirname, 'alias-loader.mjs')
register(pathToFileURL(loaderPath))
