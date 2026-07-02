import { IsArray, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreatePrescriptionDto {
  @ApiProperty({ example: 'appointment-uuid' })
  @IsString()
  @IsNotEmpty()
  appointmentId: string;

  @ApiProperty({ example: 'Hypertension' })
  @IsString()
  @IsNotEmpty()
  diagnosis: string;

  @ApiProperty({
    example: [
      {
        name: 'Amlodipine',
        dosage: '5mg',
        duration: '30 days',
        instructions: 'Once daily after breakfast',
      },
    ],
  })
  @IsArray()
  medicines: Array<{
    name: string;
    dosage: string;
    duration: string;
    instructions: string;
  }>;

  @ApiPropertyOptional({ example: 'Follow up in 2 weeks' })
  @IsOptional()
  @IsString()
  notes?: string;
}
