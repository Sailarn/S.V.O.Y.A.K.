import { createContext, useContext } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { IconButton } from '@/components/core/IconButton';
import { Switch } from '@/components/forms/Switch';
import {
  CommitArea,
  CommitField,
  decimalNumber,
  SelectField,
  wholeNumber,
} from '@/screens/editor/fields';

// The form a module's cell is edited with (docs/03-modules.md §8): drawn by the editor from the
// JSON Schema the module gives for its content and settings, with the editor's own fields. The
// module's code never runs while editing. What the schema says beyond this small part of JSON
// Schema is edited as JSON.

/** The part of JSON Schema the editor draws as fields. */
export interface FormSchema {
  type?: string;
  title?: string;
  properties?: Record<string, FormSchema>;
  items?: FormSchema;
  enum?: unknown[];
  /** Readable names for `enum`'s values, in the same order. */
  enumNames?: string[];
  /** What the field means, shown under it. */
  description?: string;
  default?: unknown;
  /** `pack-audio`: a string naming one of the pack's audio files, chosen from them (D-158). */
  format?: string;
}

/** The pack's audio files by name, for a `pack-audio` field to choose from. */
export const PackAudioFiles = createContext<readonly string[]>([]);

/** A `pack-audio` field: one of the pack's audio files, or none. */
function PackAudioField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: unknown;
  onChange: (value: unknown) => void;
}) {
  const { t } = useTranslation();
  const files = useContext(PackAudioFiles);
  const chosen = typeof value === 'string' ? value : '';
  // A file no longer in the pack still shows, so the author sees what the cell names.
  const names = chosen && !files.includes(chosen) ? [chosen, ...files] : files;
  return (
    <SelectField
      label={label}
      value={chosen}
      options={[
        { value: '', label: t('editor.module.noAudio') },
        ...names.map((name) => ({ value: name, label: name })),
      ]}
      onChange={onChange}
    />
  );
}

type JsonObject = Record<string, unknown>;

const isRecord = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A fresh value for a schema: its default, or an empty one of its type. */
export function emptyOf(schema: FormSchema): unknown {
  if (schema.default !== undefined) return schema.default;
  if (schema.type === 'object') {
    return Object.fromEntries(
      Object.entries(schema.properties ?? {}).map(([name, field]) => [name, emptyOf(field)]),
    );
  }
  if (schema.type === 'array') return [];
  if (schema.type === 'integer' || schema.type === 'number') return 0;
  if (schema.type === 'boolean') return false;
  if (schema.enum?.[0] !== undefined) return schema.enum[0];
  return '';
}

function ObjectFields({
  schema,
  value,
  onChange,
}: {
  schema: FormSchema;
  value: unknown;
  onChange: (value: JsonObject) => void;
}) {
  const current = isRecord(value) ? value : {};
  return (
    <div className="flex flex-col gap-3">
      {Object.entries(schema.properties ?? {}).map(([name, field]) => (
        <SchemaField
          key={name}
          label={field.title ?? name}
          schema={field}
          value={current[name]}
          onChange={(next) => onChange({ ...current, [name]: next })}
        />
      ))}
    </div>
  );
}

function ListFields({
  label,
  schema,
  value,
  onChange,
}: {
  label: string;
  schema: FormSchema;
  value: unknown;
  onChange: (value: unknown[]) => void;
}) {
  const { t } = useTranslation();
  const items = Array.isArray(value) ? value : [];
  const itemSchema = schema.items ?? {};

  return (
    <div className="flex flex-col gap-2">
      <span className="font-semibold font-ui text-fg-secondary text-xs/[1.2]">{label}</span>
      {items.map((item, index) => (
        <div
          // A list's items have no identity of their own but their place.
          // biome-ignore lint/suspicious/noArrayIndexKey: the place is the identity here.
          key={index}
          className="flex items-start gap-2 rounded-md border border-line-subtle bg-surface-1 p-2"
        >
          <span className="min-w-6 pt-2 text-fg-muted text-sm tabular-nums">{index + 1}.</span>
          <div className="min-w-0 flex-1">
            <SchemaField
              label=""
              schema={itemSchema}
              value={item}
              onChange={(next) => onChange(items.map((each, at) => (at === index ? next : each)))}
            />
          </div>
          <IconButton
            icon="trash"
            label={t('editor.module.removeItem')}
            variant="quiet"
            size="sm"
            onClick={() => onChange(items.filter((_, at) => at !== index))}
          />
        </div>
      ))}
      <Button size="sm" icon="plus" onClick={() => onChange([...items, emptyOf(itemSchema)])}>
        {t('editor.module.addItem')}
      </Button>
    </div>
  );
}

/** What the schema doesn't describe in fields, as JSON: committed only when it reads. */
function JsonField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: unknown;
  onChange: (value: unknown) => void;
}) {
  const text = JSON.stringify(value ?? null, null, 2);
  return (
    <CommitArea
      key={text}
      label={label}
      value={text}
      onCommit={(draft) => {
        try {
          onChange(JSON.parse(draft));
        } catch {
          // Not JSON: nothing changes; the field shows the old value again.
        }
      }}
    />
  );
}

/** One value, with the field its schema calls for, and what it means under it. */
export function SchemaField(props: {
  label: string;
  schema: FormSchema;
  value: unknown;
  onChange: (value: unknown) => void;
}) {
  const { description } = props.schema;
  if (!description) return <BareField {...props} />;
  return (
    <div className="flex flex-col gap-1">
      <BareField {...props} />
      <p className="text-fg-muted text-xs">{description}</p>
    </div>
  );
}

function BareField({
  label,
  schema,
  value,
  onChange,
}: {
  label: string;
  schema: FormSchema;
  value: unknown;
  onChange: (value: unknown) => void;
}) {
  const { t } = useTranslation();
  if (schema.type === 'object')
    return <ObjectFields schema={schema} value={value} onChange={onChange} />;
  if (schema.type === 'array') {
    return <ListFields label={label} schema={schema} value={value} onChange={onChange} />;
  }
  if (schema.enum) {
    const options = schema.enum.map((option, index) => ({
      value: String(option),
      label: schema.enumNames?.[index] ?? String(option),
    }));
    return (
      <SelectField
        label={label}
        value={String(value ?? schema.enum[0] ?? '')}
        options={options}
        onChange={(chosen) => onChange(schema.enum?.find((option) => String(option) === chosen))}
      />
    );
  }
  if (schema.type === 'string' && schema.format === 'pack-audio') {
    return <PackAudioField label={label} value={value} onChange={onChange} />;
  }
  if (schema.type === 'string') {
    const text = typeof value === 'string' ? value : '';
    return <CommitField key={text} label={label} value={text} onCommit={onChange} />;
  }
  if (schema.type === 'integer' || schema.type === 'number') {
    const text = typeof value === 'number' ? String(value) : '';
    return (
      <CommitField
        key={text}
        label={label}
        value={text}
        inputMode="numeric"
        className="w-48"
        accept={schema.type === 'integer' ? wholeNumber : decimalNumber}
        onCommit={(accepted) => onChange(Number(accepted))}
      />
    );
  }
  if (schema.type === 'boolean') {
    const on = value === true;
    return (
      <div className="flex items-center justify-between gap-3">
        <span className="font-semibold font-ui text-fg-secondary text-xs/[1.2]">{label}</span>
        <Switch
          checked={on}
          label={on ? t('newGame.on') : t('newGame.off')}
          name={label}
          onChange={onChange}
        />
      </div>
    );
  }
  return <JsonField label={label} value={value} onChange={onChange} />;
}
