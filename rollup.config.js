import typescript from '@rollup/plugin-typescript'
import json from '@rollup/plugin-json'
import terser from '@rollup/plugin-terser'
import dts from 'rollup-plugin-dts'
import path from 'path'

const input = 'index.ts'
const jsOutBase = 'dist/event-kit.'
const dtsOutFile = 'dist/index.d.ts'
const umdName = 'EventKit'

// IE 9–11 in IE 8 document mode parse ES3: no reserved word as a property name, and
// Object.defineProperty on DOM objects only.
const generatedCode = {reservedNamesAsProps: false}
const esModuleMarker = 'Object.defineProperty(exports, \'__esModule\', { value: true });'
const es3Marker = {
	name: 'es3-module-marker',
	renderChunk(code) {
		if (code.indexOf(esModuleMarker) < 0) return null
		
		return {code: code.replace(esModuleMarker, 'try { ' + esModuleMarker + ' } catch (e) { exports.__esModule = true; }'), map: null}
	},
}

const formats = [
	{format: 'es', extension: 'mjs', minExtension: 'min.mjs'},
	{format: 'cjs', extension: 'cjs', minExtension: 'min.cjs', exports: 'named'},
	{format: 'umd', extension: 'umd.js', minExtension: 'umd.min.js', exports: 'named'},
]

const jsBundles = formats.map((fmt) => {
	const outputs = [
		{
			file: jsOutBase + fmt.extension,
			format: fmt.format,
			exports: fmt.exports,
			name: umdName,
			sourcemap: true,
			generatedCode,
		},
	]
	
	if (fmt.minExtension) {
		outputs.push({
			file: jsOutBase + fmt.minExtension,
			format: fmt.format,
			exports: fmt.exports,
			name: umdName,
			sourcemap: true,
			generatedCode,
			plugins: [terser({ie8: true})],
		})
	}
	
	return {
		input,
		plugins: [
			typescript({tsconfig: './tsconfig.json'}),
			json(),
			es3Marker,
		],
		output: outputs,
	}
})

const dtsBundle = {
	input,
	plugins: [dts({compilerOptions: {removeComments: false}})],
	output: {
		file: path.resolve(dtsOutFile),
		format: 'es',
	},
}

export default [...jsBundles, dtsBundle]
