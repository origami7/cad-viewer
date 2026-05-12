<template>
  <div class="features-section">
    <el-row :gutter="24">
      <el-col :span="8">
        <div class="feature-card">
          <div class="feature-icon primary">
            <el-icon :size="28"><Connection /></el-icon>
          </div>
          <h3 class="feature-title">AI一键算量</h3>
          <p class="feature-desc">上传图纸自动识别，一键生成精准工程量清单</p>
        </div>
      </el-col>
      <el-col :span="8">
        <div class="feature-card">
          <div class="feature-icon primary">
            <el-icon :size="28"><DataLine /></el-icon>
          </div>
          <h3 class="feature-title">算量结果可视化</h3>
          <p class="feature-desc">图表直观展示，分类统计清晰明了</p>
        </div>
      </el-col>
      <el-col :span="8">
        <div class="feature-card">
          <div class="feature-icon primary">
            <el-icon :size="28"><Edit /></el-icon>
          </div>
          <h3 class="feature-title">支持复核完善</h3>
          <p class="feature-desc">人工复核调整，确保算量结果准确无误</p>
        </div>
      </el-col>
    </el-row>
  </div>
</template>

<script setup lang="ts">
import { Connection, DataLine, Edit } from '@element-plus/icons-vue'
</script>

<style scoped>
.features-section {
  width: 100%;
}

.feature-card {
  background-color: #ffffff;
  border-radius: 16px;
  padding: 28px 24px;
  transition: all 0.3s ease;
  cursor: pointer;
}

.feature-card:hover {
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.1);
  transform: translateY(-4px);
}

.feature-icon {
  width: 56px;
  height: 56px;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 16px;
}

.feature-icon.primary {
  background-color: #e6f4ff;
  color: #3761ff;
}

.feature-title {
  font-size: 18px;
  font-weight: 600;
  color: #1a1a1a;
  margin: 0 0 8px 0;
}

.feature-desc {
  font-size: 14px;
  color: #888;
  margin: 0;
  line-height: 1.6;
}
</style>
