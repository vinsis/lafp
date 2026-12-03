import { batch, For, Index } from 'solid-js';
import type { ArrayNode, ScalarNode } from '~/lib/nodes/state/Node';
import { num, scalar } from '~/lib/nodes/jax';
import { expectNode, useSetNode, type UiArg } from '~/lib/ui/nodeHandle';
import { caseArgs } from './case';

/** One field of a number's bits, e.g. the exponent: its name, its number of bits and its color. */
type Field = { label: string; bits: number; color: string };

/**
 * `pie.ui.float_bits(n, [bits_a, bits_b], fields=[[...], [...]], presets=[{...}, {...}])`: the bits of the Array of
 * Scalars that Scalar `n` picks, by index, as one box per bit. Clicking a box flips its bit between 0 and 1.
 *
 * - `fields`: one list of fields per Array, from the leftmost bit. Each field is a dict: `label` (shown under its
 *   bits), `bits` (how many) and `color`. A field's bits add up to its Array's length.
 * - `presets`: one dict per Array, from a button label to a bit string, e.g. `{'Max': '0 11110 1111111111'}`.
 *   Spaces are ignored. Clicking a button writes the string into the Array. Every label of every dict shows, in the
 *   order first seen; a label the picked Array's dict lacks shows disabled. A button is lit while the bits match it.
 *   A preset can also be a list `[bits, regex]`: the button writes `bits`, and is lit while the bits, with no spaces,
 *   fully match `regex`, e.g. `['0 11111 1000000000', '[01]11111(?!0{10}$)[01]{10}']` for every NaN of FP16.
 */
export function FloatBits(props: { args: UiArg[]; fields?: Field[][]; presets?: Record<string, string | [string, string]>[] }) {
  const { items, picked } = caseArgs(props.args);
  const setNode = useSetNode();
  const fields = props.fields;
  if (fields?.length !== items.length) {
    throw new Error(`needs \`fields\`, one list of fields per Array: got ${fields?.length ?? 0} lists for ${items.length} Arrays`);
  }
  const presets: Record<string, string | [string, string]>[] = props.presets ?? items.map(() => ({}));
  if (presets.length !== items.length) throw new Error(`got ${presets.length} preset dicts for ${items.length} Arrays`);
  const arrays = items.map((item) => expectNode<ArrayNode>(item, ['Array'])[0]);
  const labels = [...new Set(presets.flatMap((p) => Object.keys(p)))];

  const bitNodes = () => {
    const i = picked();
    const array = arrays[i]();
    if (array.itemType !== 'Scalar') throw new Error(`expects Arrays of Scalars, got an Array of ${array.itemType}`);
    const length = fields[i].reduce((sum, f) => sum + f.bits, 0);
    if (array.items.length !== length) throw new Error(`Array ${i} has ${array.items.length} items, but its fields have ${length} bits`);
    return array.items as ScalarNode[];
  };
  const values = () => bitNodes().map((item) => (num(item.value) !== 0 ? 1 : 0));
  // Each field with the index of its first bit.
  const layout = () => {
    let start = 0;
    return fields[picked()].map((f) => {
      const placed = { ...f, start };
      start += f.bits;
      return placed;
    });
  };
  const pattern = (label: string) => {
    const preset = presets[picked()][label];
    if (preset === undefined) return undefined;
    const bits = (typeof preset === 'string' ? preset : preset[0]).replace(/ /g, '');
    if (!/^[01]*$/.test(bits) || bits.length !== bitNodes().length) {
      throw new Error(`preset "${label}" of Array ${picked()} must be ${bitNodes().length} 0s and 1s, got "${bits}"`);
    }
    return bits;
  };
  const lit = (label: string) => {
    const preset = presets[picked()][label];
    if (Array.isArray(preset)) return new RegExp(`^(?:${preset[1]})$`).test(values().join(''));
    return pattern(label) === values().join('');
  };

  const flip = (k: number) => setNode(bitNodes()[k], { value: scalar(values()[k] ? 0 : 1) });
  const write = (bits: string) => {
    batch(() => bitNodes().forEach((item, k) => setNode(item, { value: scalar(Number(bits[k])) })));
  };

  return (
    <div class="pie-float">
      <div class="pie-float-fields">
        <For each={layout()}>
          {(field) => (
            <div class="pie-float-field">
              <div class="pie-float-field-bits">
                <Index each={values().slice(field.start, field.start + field.bits)}>
                  {(bit, j) => (
                    <button
                      type="button"
                      class="pie-float-bit"
                      style={{ 'border-color': field.color, background: bit() ? field.color : 'transparent', color: bit() ? '#fff' : field.color }}
                      aria-label={`${field.label}, bit ${j + 1} of ${field.bits}`}
                      onClick={() => flip(field.start + j)}
                    >
                      {bit()}
                    </button>
                  )}
                </Index>
              </div>
              <div class="pie-float-field-label" style={{ color: field.color, 'border-top-color': field.color }}>{field.label}</div>
            </div>
          )}
        </For>
      </div>
      {labels.length > 0 && (
        <div class="pie-float-presets">
          <For each={labels}>
            {(label) => (
              <button
                type="button"
                classList={{ lit: pattern(label) !== undefined && lit(label) }}
                disabled={pattern(label) === undefined}
                title={pattern(label) === undefined ? 'Not in this format' : undefined}
                onClick={() => write(pattern(label)!)}
              >
                {label}
              </button>
            )}
          </For>
        </div>
      )}
    </div>
  );
}
