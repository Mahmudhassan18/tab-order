import { describe, expect, it } from 'vitest';
import { predict } from '../src/predict.js';

const tags = (html: string, reverse = false) => predict(html, reverse).map(stop => stop.tag);
const labels = (html: string, reverse = false) => predict(html, reverse).map(stop => stop.label);

describe('predict', () => {
  it('finds natural stops in document order', () => {
    expect(tags(`
      <a>Missing href</a><a href="">Link</a><button>Button</button>
      <input type="hidden"><input><select></select><textarea></textarea><div></div>
    `)).toEqual(['a', 'button', 'input', 'select', 'textarea']);
  });

  it('sorts positive indices first, breaking ties by document order', () => {
    expect(labels(`
      <button>Natural</button><p tabindex="4">Four A</p>
      <a tabindex="1">One</a><div tabindex="0">Zero</div><p tabindex="4">Four B</p>
    `)).toEqual(['One', 'Four A', 'Four B', 'Natural', 'Zero']);
  });

  it('reverses the complete sequence for Shift+Tab', () => {
    const html = '<button>Natural</button><div tabindex="2">A</div><div tabindex="2">B</div>';
    expect(labels(html, true)).toEqual(['Natural', 'B', 'A']);
  });

  it('skips negative indices while visiting their descendants', () => {
    expect(labels('<div tabindex="-2"><button>Child</button></div><a href="#" tabindex="-1">Skip</a>'))
      .toEqual(['Child']);
  });

  it('skips disabled and hidden stops, including descendants of hidden ancestors', () => {
    expect(labels(`
      <button disabled="false" tabindex="1">Disabled</button>
      <div hidden="false" tabindex="0"><div><a href="#" tabindex="2">Hidden descendant</a></div></div>
      <button hidden>Hidden</button><input type="HIDDEN" tabindex="2" aria-label="Hidden input">
      <button>Visible</button>
    `)).toEqual(['Visible']);
  });

  it('uses natural focusability for unparseable tabindex values', () => {
    expect(tags('<div tabindex="auto"></div><button tabindex=""></button><p tabindex=" +1 "></p>'))
      .toEqual(['p', 'button']);
  });

  it('counts skipped siblings and includes the parser’s implied elements in paths', () => {
    expect(predict(`
      <table><tr><td><button hidden>Skip</button><span></span><button>Keep</button>
      <tr><td><button>Next row</button></table>
    `).map(stop => stop.path)).toEqual([
      'html>body>table>tbody>tr>td>button:nth-of-type(2)',
      'html>body>table>tbody>tr:nth-of-type(2)>td>button',
    ]);
  });

  it('prints simple control labels and normalizes descendant text', () => {
    expect(labels(`
      <label for="mail"> Email   address </label><input id="mail">
      <label> Plan <select><option>Basic</option></select></label>
      <button aria-label="Save profile">Save</button><input type="submit" value="Send">
      <a href="#"> Leave <strong>without saving</strong> </a>
    `)).toEqual(['Email address', 'Plan', 'Save profile', 'Send', 'Leave without saving']);
  });

  it('returns an empty sequence when there are no stops', () => {
    expect(predict('<article><p>Text</p></article>', true)).toEqual([]);
  });
});
