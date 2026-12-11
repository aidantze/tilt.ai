import { describe, expect, it } from 'vitest';
import { clearDigit, fillDigits } from './otp';

const empty = () => Array(6).fill('');

describe('fillDigits', () => {
  it('types one digit and moves to the next box', () => {
    expect(fillDigits(empty(), 0, '4')).toEqual({ digits: ['4', '', '', '', '', ''], focus: 1 });
  });
  it('pastes a full code into all boxes from any box', () => {
    expect(fillDigits(empty(), 3, '123456')).toEqual({ digits: ['1', '2', '3', '4', '5', '6'], focus: 5 });
  });
  it('strips spaces and dashes from a pasted code', () => {
    expect(fillDigits(empty(), 0, '123-456').digits.join('')).toBe('123456');
  });
  it('pastes a partial code from the current box', () => {
    expect(fillDigits(empty(), 2, '78')).toEqual({ digits: ['', '', '7', '8', '', ''], focus: 4 });
  });
  it('ignores letters', () => {
    const d = empty();
    expect(fillDigits(d, 1, 'ab')).toEqual({ digits: d, focus: 1 });
  });
  it('replaces a filled box when typing over it', () => {
    expect(fillDigits(['1', '2', '3', '4', '5', '6'], 5, '9').digits[5]).toBe('9');
  });
});

describe('clearDigit', () => {
  it('clears the current box first', () => {
    expect(clearDigit(['1', '2', '', '', '', ''], 1)).toEqual({ digits: ['1', '', '', '', '', ''], focus: 1 });
  });
  it('moves back and clears when the box is empty', () => {
    expect(clearDigit(['1', '2', '', '', '', ''], 2)).toEqual({ digits: ['1', '', '', '', '', ''], focus: 1 });
  });
  it('stays on the first box', () => {
    expect(clearDigit(empty(), 0).focus).toBe(0);
  });
});
