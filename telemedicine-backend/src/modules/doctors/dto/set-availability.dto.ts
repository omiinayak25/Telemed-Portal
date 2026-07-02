import { IsIn, Matches } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { WEEK_DAYS } from '../../../shared/constants/app.constants';
import { TIME_HHMM } from '../../appointments/dto/create-appointment.dto';

export class SetAvailabilityDto {
  @ApiProperty({ example: 'MONDAY', enum: WEEK_DAYS })
  @IsIn(WEEK_DAYS, { message: `day must be one of: ${WEEK_DAYS.join(', ')}` })
  day: string;

  @ApiProperty({ example: '09:00', description: 'Zero-padded 24h HH:MM' })
  @Matches(TIME_HHMM, { message: 'startTime must be in HH:MM (24h) format' })
  startTime: string;

  @ApiProperty({ example: '17:00', description: 'Zero-padded 24h HH:MM' })
  @Matches(TIME_HHMM, { message: 'endTime must be in HH:MM (24h) format' })
  endTime: string;
}
