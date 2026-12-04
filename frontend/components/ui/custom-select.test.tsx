import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { CustomSelect } from './custom-select';

const options = [{ value: 'Fluid', label: '流動資產' }, { value: 'Stock', label: '股票' }];

describe('CustomSelect', () => {
    it('is a labelled native select that reports the chosen value', () => {
        const onChange = vi.fn();
        render(<><label htmlFor="cat">分類</label><CustomSelect id="cat" value="Fluid" onChange={onChange} options={options} /></>);
        const select = screen.getByLabelText('分類');
        expect(select.tagName).toBe('SELECT');
        fireEvent.change(select, { target: { value: 'Stock' } });
        expect(onChange).toHaveBeenCalledWith('Stock');
    });

    it('shows the placeholder when the value matches no option', () => {
        render(<CustomSelect aria-label="連接" value="" onChange={() => {}} options={options} placeholder="選擇連接" />);
        expect((screen.getByLabelText('連接') as HTMLSelectElement).selectedOptions[0].textContent).toBe('選擇連接');
    });
});
