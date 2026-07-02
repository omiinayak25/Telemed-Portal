import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
} from '@nestjs/swagger';
import { DoctorsService } from './doctors.service';
import { CreateDoctorProfileDto } from './dto/create-doctor-profile.dto';
import { SetAvailabilityDto } from './dto/set-availability.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../../shared/decorators/roles.decorator';
import { CurrentUser } from '../../shared/decorators/current-user.decorator';
import { PaginationQueryDto } from '../../shared/dto/pagination-query.dto';
import { Role } from '@prisma/client';

@ApiTags('Doctors')
@Controller('doctors')
export class DoctorsController {
  constructor(private doctorsService: DoctorsService) {}

  @Get()
  @ApiOperation({ summary: 'Get all approved doctors (paginated)' })
  @ApiQuery({ name: 'specialization', required: false })
  findAll(
    @Query() query: PaginationQueryDto,
    @Query('specialization') specialization?: string,
  ) {
    return this.doctorsService.findAll(query, specialization);
  }

  @Get('specializations')
  @ApiOperation({ summary: 'Get all available specializations' })
  getSpecializations() {
    return this.doctorsService.getSpecializations();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get doctor by profile ID' })
  findOne(@Param('id') id: string) {
    return this.doctorsService.findOne(id);
  }

  @Post('profile')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.DOCTOR)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create or update doctor profile' })
  createProfile(
    @CurrentUser('id') userId: string,
    @Body() dto: CreateDoctorProfileDto,
  ) {
    return this.doctorsService.createProfile(userId, dto);
  }

  @Post('availability')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.DOCTOR)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Set availability slot' })
  setAvailability(
    @CurrentUser('id') userId: string,
    @Body() dto: SetAvailabilityDto,
  ) {
    return this.doctorsService.setAvailability(userId, dto);
  }

  @Get('my/availability')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.DOCTOR)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get my availability slots' })
  getAvailability(@CurrentUser('id') userId: string) {
    return this.doctorsService.getAvailability(userId);
  }
}
