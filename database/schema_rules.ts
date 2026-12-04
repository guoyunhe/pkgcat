import type { ColumnInfo, SchemaRules } from '@adonisjs/lucid/types/schema_generator'

function booleanColumn() {
  return {
    tsType: 'boolean',
    decorators: [
      {
        name: '@column',
        args: {
          prepare: (value: boolean | null) => (value === null ? null : Number(value)),
          consume: (value: boolean | number | null) => (value === null ? null : Boolean(value)),
        },
      },
    ],
  } satisfies ColumnInfo
}

/**
 * Factory for JSON column rules. Returns a `ColumnInfo` with JSON serialize/deserialize decorators
 * and the given TS type.
 */
function jsonColumn(tsType: string): ColumnInfo {
  return {
    tsType,
    decorators: [
      {
        name: '@column',
        args: {
          prepare: (value: any) => (value ? JSON.stringify(value) : value),
          consume: (value: any) => (typeof value === 'string' ? JSON.parse(value) : value),
        },
      },
    ],
  }
}

export default {
  types: {
    boolean: booleanColumn(),
  },
  tables: {
    apps: {
      columns: {
        name: jsonColumn('Record<string, string>'),
        summary: jsonColumn('Record<string, string>'),
        description: jsonColumn('Record<string, string>'),
      },
    },
  },
} satisfies SchemaRules
