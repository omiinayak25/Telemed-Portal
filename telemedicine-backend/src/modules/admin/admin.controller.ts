import {
  Controller,
  Get,
  Patch,
  Delete,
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
import { AdminService } from './admin.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../../shared/decorators/roles.decorator';
import { CurrentUser } from '../../shared/decorators/current-user.decorator';
import { Role } from '@prisma/client';
import { PaginationQueryDto } from '../../shared/dto/pagination-query.dto';

@ApiTags('Admin')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
@Controller('admin')
export class AdminController {
  constructor(private adminService: AdminService) {}

  @Get('dashboard')
  @ApiOperation({ summary: 'Get admin dashboard statistics' })
  getDashboard() {
    return this.adminService.getDashboardStats();
  }

  @Get('doctors/pending')
  @ApiOperation({ summary: 'Get pending doctor approvals' })
  getPendingDoctors() {
    return this.adminService.getPendingDoctors();
  }

  @Patch('doctors/:id/approve')
  @ApiOperation({ summary: 'Approve a doctor' })
  approveDoctor(@Param('id') id: string, @CurrentUser('id') actorId: string) {
    return this.adminService.approveDoctor(id, actorId);
  }

  @Delete('doctors/:id/reject')
  @ApiOperation({ summary: 'Reject a doctor (soft delete)' })
  rejectDoctor(@Param('id') id: string, @CurrentUser('id') actorId: string) {
    return this.adminService.rejectDoctor(id, actorId);
  }

  @Get('users')
  @ApiQuery({ name: 'role', required: false, enum: Role })
  @ApiOperation({ summary: 'Get all users (paginated, searchable)' })
  getAllUsers(
    @Query() query: PaginationQueryDto,
    @Query('role') role?: string,
  ) {
    return this.adminService.getAllUsers(query, role);
  }

  @Patch('users/:id/toggle-status')
  @ApiOperation({ summary: 'Activate/Deactivate a user' })
  toggleUserStatus(
    @Param('id') id: string,
    @CurrentUser('id') actorId: string,
  ) {
    return this.adminService.toggleUserStatus(id, actorId);
  }

  @Get('payments')
  @ApiOperation({ summary: 'Get all payments (paginated)' })
  getAllPayments(@Query() query: PaginationQueryDto) {
    return this.adminService.getAllPayments(query);
  }
}
