import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { Matches } from 'class-validator';

/** Minor-unit amount as non-negative integer string. */
export const IsMoney = () =>
    applyDecorators(
        Transform(({ value }) =>
            typeof value === 'number' ? String(value) : value,
        ),
        Matches(/^\d+$/, { message: 'must be a non-negative integer (minor units)' }),
    );
