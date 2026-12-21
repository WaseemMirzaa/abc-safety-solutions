import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { PurchaseEntity } from '../entities/purchase.entity'
import { PurchasesService } from './purchases.service'

@Module({
  imports: [TypeOrmModule.forFeature([PurchaseEntity])],
  providers: [PurchasesService],
  exports: [PurchasesService],
})
export class PurchasesModule {}
