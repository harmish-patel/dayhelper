import type { CodegenConfig } from '@graphql-codegen/cli';

const config: CodegenConfig = {
  schema: 'http://localhost:4000/graphql',
  generates: {
    'schema.graphql': {
      plugins: ['schema-ast'],
    },
  },
  hooks: { afterAllFileWrite: ['prettier --write'] },
};

export default config;
