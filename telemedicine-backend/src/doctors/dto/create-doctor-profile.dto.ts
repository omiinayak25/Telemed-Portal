import {
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateDoctorProfileDto {
  @ApiProperty({ example: 'Cardiology' })
  @IsString()
  @IsNotEmpty()
  specialization: string;

  @ApiProperty({ example: 5 })
  @IsNumber()
  @Min(0)
  experience: number;

  @ApiProperty({ example: 'MBBS, MD' })
  @IsString()
  @IsNotEmpty()
  qualification: string;

  @ApiPropertyOptional({ example: 'Experienced cardiologist...' })
  @IsOptional()
  @IsString()
  bio?: string;

  @ApiProperty({ example: 500 })
  @IsNumber()
  @Min(0)
  fee: number;
}
