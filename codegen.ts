import type { CodegenConfig } from '@graphql-codegen/cli';

const config: CodegenConfig = {
  schema: 'http://localhost:4000/graphql',
  documents: ['**/*.tsx', '!node_modules/**'],
  generates: {
    './gql/': {
      preset: 'client',
      config: {
        scalars: {
          Date: 'string',
          DateTime: 'string',
        },
      },
    },
  },
  // Format every generated file so `npm run codegen` output matches `npm run format` —
  // otherwise the two keep reformatting gql/ back and forth.
  hooks: { afterAllFileWrite: ['prettier --write'] },
};

export default config;
