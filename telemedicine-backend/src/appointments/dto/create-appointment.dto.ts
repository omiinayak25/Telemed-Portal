import {
  IsDateString,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** Canonical zero-padded 24-hour time, e.g. "09:00" — required for correct slot comparison. */
export const TIME_HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

export class CreateAppointmentDto {
  @ApiProperty({ example: 'doctor-uuid-here' })
  @IsString()
  @IsNotEmpty()
  doctorId: string;

  @ApiProperty({ example: '2026-04-10' })
  @IsDateString()
  date: string;

  @ApiProperty({ example: '10:00', description: 'Zero-padded 24h HH:MM' })
  @Matches(TIME_HHMM, {
    message: 'time must be in HH:MM (24h, zero-padded) format',
  })
  time: string;

  @ApiPropertyOptional({ example: 'I have been having chest pain...' })
  @IsOptional()
  @IsString()
  notes?: string;
}
