import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { AppointmentsService } from './appointments.service';
import { CreateAppointmentDto } from './dto/create-appointment.dto';
import { UpdateAppointmentStatusDto } from './dto/update-appointment-status.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../../shared/decorators/roles.decorator';
import { CurrentUser } from '../../shared/decorators/current-user.decorator';
import { Role } from '@prisma/client';
import { PaginationQueryDto } from '../../shared/dto/pagination-query.dto';
import type { AuthenticatedUser } from '../../shared/types/authenticated-user';

@ApiTags('Appointments')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('appointments')
export class AppointmentsController {
  constructor(private appointmentsService: AppointmentsService) {}

  @Post()
  @UseGuards(RolesGuard)
  @Roles(Role.PATIENT)
  @ApiOperation({ summary: 'Book an appointment (Patient)' })
  create(
    @CurrentUser('id') patientId: string,
    @Body() dto: CreateAppointmentDto,
  ) {
    return this.appointmentsService.create(patientId, dto);
  }

  @Get('my/patient')
  @UseGuards(RolesGuard)
  @Roles(Role.PATIENT)
  @ApiOperation({ summary: 'Get my appointments (Patient), paginated' })
  getPatientAppointments(
    @CurrentUser('id') patientId: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.appointmentsService.findPatientAppointments(patientId, query);
  }

  @Get('my/doctor')
  @UseGuards(RolesGuard)
  @Roles(Role.DOCTOR)
  @ApiOperation({ summary: 'Get my appointments (Doctor), paginated' })
  getDoctorAppointments(
    @CurrentUser('id') doctorId: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.appointmentsService.findDoctorAppointments(doctorId, query);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get appointment details (participants/admin only)',
  })
  findOne(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.appointmentsService.findOne(id, user);
  }

  @Patch(':id/status')
  @ApiOperation({
    summary: 'Update appointment status (validated transitions)',
  })
  updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateAppointmentStatusDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.appointmentsService.updateStatus(id, dto.status, user);
  }
}
