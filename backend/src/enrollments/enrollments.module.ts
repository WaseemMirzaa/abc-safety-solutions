import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { EnrollmentEntity } from '../entities/enrollment.entity'
import { ProgressEntity } from '../entities/progress.entity'
import { CertificateEntity } from '../entities/certificate.entity'
import { PurchasesModule } from '../purchases/purchases.module'
import { EnrollmentsService } from './enrollments.service'
import { EnrollmentsController } from './enrollments.controller'
import { CoursesModule } from '../courses/courses.module'
import { PromoCodesModule } from '../promo-codes/promo-codes.module'

@Module({
  imports: [
    TypeOrmModule.forFeature([EnrollmentEntity, ProgressEntity, CertificateEntity]),
    PurchasesModule,
    CoursesModule,
    PromoCodesModule,
  ],
  controllers: [EnrollmentsController],
  providers: [EnrollmentsService],
  exports: [EnrollmentsService],
})
export class EnrollmentsModule {}
